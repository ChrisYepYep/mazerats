/* The rebuild (25 Dec 2026): every page of the new design, drawn from the live
   archive. Local only (see index.html). It reads the site's public data and
   writes nothing, bar one thing: a signed-in visitor's own Completed and Saved
   ticks, through the same address the site itself uses.

   One page, many addresses. go() draws the page an address names; the window,
   its tabs and the big title come from frame(). Leaving a page keeps where it
   was scrolled to, so X and Back land on the same spot in a list. */
(function () {
"use strict";
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const FN = "/.netlify/functions/", BASE = "/rebuild";
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const get = (u, d) => fetch(u, { credentials: "same-origin" }).then(r => r.ok ? r.json() : Promise.reject(r.status)).catch(() => d);
const list = (d, k) => Array.isArray(d) ? d : d && Array.isArray(d[k]) ? d[k] : [];
const plural = (n, w, many) => n + " " + (n === 1 ? w : many || w + "s");
const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window */ } } };
// The decorations some mazes put round their names are pixel-font glyphs; the big titles drop them.
const clean = s => String(s || "").replace(/[ªÕ*]/g, "").replace(/\[\s*\]/g, "").replace(/\s+/g, " ").trim();
const DIFF = { easy: "Easy", medium: "Medium", hard: "Hard", "very-hard": "Very hard", extreme: "Extreme" };
const DI = Object.keys(DIFF);
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const opened = d => { const [y, m, n] = String(d || "").slice(0, 10).split("-"); return !y ? "" : (n ? +n + " " : "") + (m ? MON[m - 1] + " " : "") + y; };
const when = (d, long) => { const t = new Date(d); if (isNaN(t)) return ""; const h = String(t.getUTCHours()).padStart(2, "0") + ":" + String(t.getUTCMinutes()).padStart(2, "0"); return (long ? DAY[t.getUTCDay()] + " " : "") + t.getUTCDate() + " " + MON[t.getUTCMonth()] + (long ? "" : " " + t.getUTCFullYear()) + (long ? ", " + h + " UTC" : ""); };
const AR = "<i class=ar></i>";
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

const D = { rooms: [], events: [], guides: [], articles: [], posts: [], set: {}, me: null, cuts: {}, picks: {}, credits: [] };
const walked = new Set(store.get("mazerats_walked", [])), saved = new Set(store.get("mazerats_saved", []));

/* ------------------------------------------------------------ pictures */
const isFilm = s => /\.(mp4|webm)(\?|$)/i.test(s || "");
const abs = s => !s ? "" : /^(https?:|\/|data:)/.test(s) ? s : "/" + s;
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 10;
// A smaller copy where the picture is drawn small, always a whole-number step down.
function small(src, css, w) {
    const u = abs(src); if (!u || /^(https?:|data:)/.test(u) || isFilm(u) || /\.gif/i.test(u)) return u;
    return GuideText.thumbSrc(encodeURI(decodeURI(u)), css, w || 0);
}
const cutOf = s => { const c = D.cuts[s]; return c && c.length > 2 ? c : null; };
const imgTag = (src, css, w, x, now) => `<img src="${esc(small(src, css, w))}" data-full="${esc(abs(src))}" loading="${now ? "eager" : "lazy"}" decoding="async" ${x || 'alt=""'}>`;
/* One room, cut out: fitted into W x H (rem). A picture with no outline is
   shown as a rounded photo of the same size. */
function cut(src, W, H, o) {
    o = o || {}; const c = cutOf(src);
    if (!c) return photo(src, W * rem(), `style="width:${W * .92}rem;max-width:100%;height:${H * .86}rem"`);
    const [w, h, id, x, y, bw, bh] = c, k = Math.min(W / bw, H / bh), f = v => +v.toFixed(3);
    return `<span class="cs${o.small ? " small" : ""}"><span class="cut" style="width:${f(bw * k)}rem;aspect-ratio:${bw}/${bh};--m:url(/rebuild-site/cut/${id}.png)">${imgTag(src, w * k * rem(), w, `alt="" style="width:${f(w / bw * 100)}%;aspect-ratio:${w}/${h};left:${f(-x / bw * 100)}%;top:${f(-y / bh * 100)}%"`, o.now)}</span></span>`;
}
const photo = (src, css, x) => src ? `<img class="photo" src="${esc(small(src, css || 500, (D.cuts[src] || [])[0]))}" data-full="${esc(abs(src))}" loading="${/data-now/.test(x) ? "eager" : "lazy"}" decoding="async" alt="" ${x || ""}>` : `<span class="photo" ${x || ""}></span>`;
// A smaller copy that fails is swapped for the picture itself, once.
addEventListener("error", e => { const t = e.target; if (t && t.tagName === "IMG" && t.dataset.full) { const f = t.dataset.full; delete t.dataset.full; if (t.getAttribute("src") !== f) { t.src = f; return; } } if (t && t.tagName === "IMG" && t.parentElement && t.parentElement.classList.contains("read")) t.remove(); }, true); // a page's own banner whose file has gone
// A banner wider than its card is shown whole on a dark ground, never cropped through its words.
addEventListener("load", e => { const t = e.target; if (t && t.tagName === "IMG" && t.classList.contains("photo") && t.closest(".ev,.art,.also,.log") && t.naturalWidth / t.naturalHeight > 2.05) t.style.objectFit = "contain"; }, true);

/* ------------------------------------------------------------ mazes */
const isHall = r => (r.tags || []).includes("Hallway") || r.slug === "hallway";
const pics = r => (r.gallery || []).filter(g => g && g.image);
// The rooms that stand for a maze, best first: chosen in picks.json, else its first cut-out.
function faces(r) {
    const all = [...pics(r).map(g => g.image), (r.entrance || {}).image, (r.finish || {}).image].filter(Boolean);
    const p = (D.picks[r.slug] || []).filter(s => all.includes(s));
    return [...new Set([...p, ...all.filter(cutOf), ...all, r.thumb].filter(Boolean))];
}
const face = r => faces(r)[0];
const makers = r => String(r.creator || "").split(",").map(s => s.trim()).filter(Boolean);
const open = r => r.status !== "closed";
const byName = (a, b) => a.title.localeCompare(b.title, "en", { numeric: true });
const mazeUrl = r => `${BASE}/maze/${r.slug}`;
const chip = (c, t) => `<span class="chip ${c}">${esc(t)}</span>`;
const mazeChips = (r, tags) => `<span class="chips">${r.difficulty ? chip(r.difficulty, DIFF[r.difficulty] || r.difficulty) : ""}${chip(open(r) ? "open" : "", open(r) ? "Open" : "Archived")}${(r.tags || []).slice(0, tags || 0).map(t => chip("", t)).join("")}</span>`;
const mazeCard = (r, wide) => `<a class="card mz${wide ? " w2" : ""}" href="${mazeUrl(r)}">${walked.has(r.id) ? `<span class="tick">${chip("", "Completed")}</span>` : ""}<span class="c">${cut(face(r), wide ? 46 : 33, wide ? 31 : 23.6)}</span><span class="t"><h3>${esc(r.title)}</h3><span class="v">by <span class="am">${esc(r.creator)}</span>${r.added ? `<br>Opened ${opened(r.added)}` : ""}${wide ? `<br>${plural(pics(r).length, "picture")}` : ""}</span>${mazeChips(r, wide ? 3 : 0)}</span></a>`;
// Four across: as many double-width cards as it takes to leave no gaps.
function grid(rs) {
    const wides = rs.length === 1 ? 1 : (4 - rs.length % 4) % 4, q = rs.slice(), out = [];
    let left = wides;
    while (q.length) { if (left) { out.push(mazeCard(q.shift(), true)); left--; if (left && q.length <= left) continue; } for (let i = 0; i < 2 && q.length > (left || 0); i++) out.push(mazeCard(q.shift())); if (!left) while (q.length) out.push(mazeCard(q.shift())); }
    return `<div class="grid">${out.join("")}</div>`;
}
/* The featured maze: a new one each day at midnight UTC, the same for everyone.
   Every open maze has its turn, in a shuffled order, before any comes round again. */
function featured() {
    const day = Math.floor(Date.now() / 864e5), rs = D.rooms.filter(r => open(r) && !isHall(r) && cutOf(face(r)));
    if (!rs.length) return D.rooms[0];
    const turn = Math.floor(day / rs.length);
    return rs.slice().sort((a, b) => hash(turn + a.slug) - hash(turn + b.slug))[day % rs.length];
}

/* ------------------------------------------------------------ the window */
const TABS = [["", "Home", "/assets/img/rat_sit3.png", 36], ["mazes", "Mazes", "/assets/img/mazes_icon_active.png", 36], ["events", "Events", "/assets/img/events_icon_active.png", 40], ["guides", "Guides", "/assets/furni/glukko_book1_0_0_a.png", 26], ["games", "Games", "/assets/furni/falling_furni_arcade_1_2_a.png", 40], ["hallway", "Hallway", "/assets/img/door_open_icon_active.png", 34], ["more", "More", "/assets/furni/jukebox_0_4_a.png", 36]];
// Which tab a page belongs under: the tabs are on every page, so the way to the rest is always there.
const UNDER = { maze: "mazes", timeline: "mazes", furni: "mazes", event: "events", guide: "guides", article: "guides", articles: "guides", "whats-new": "guides", leaderboards: "games", player: "more", players: "more", contributors: "more" };
const where = () => { const a = location.pathname.split("/")[2] || ""; return a === "play" ? PLAYING(location.pathname.split("/")[3]) : UNDER[a] || a; };
// What the Warren has taken off the current site's menu stays off this one.
const hid = id => ((D.set.menuLayout || {}).hidden || []).includes(id);
const tabs = on => `<nav class="tabs" aria-label="Sections">${TABS.map(([k, n, i, h]) => `<a class="tab${k === on ? " on" : ""}" href="${BASE}${k ? "/" + k : ""}"${k === on ? ' aria-current="page"' : ""}><img src="${i}" alt="" style="height:${h}px">${n}</a>`).join("")}</nav>`;
const subs = a => `<div class="subs">${a.map(([k, n, on]) => `<button type="button" data-sub="${k}" class="${on ? "on" : ""}" aria-pressed="${!!on}">${n}</button>`).join("")}</div>`;
const LENS = '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="#8a6a45" stroke-width="4"/><path d="M15 15l9 9" stroke="#8a6a45" stroke-width="5"/></svg>';
const find = (ph, v, x) => `<form class="strip" role="search"><span class="find">${LENS}<input class="inp" type="search" name="q" autocomplete="off" placeholder="${ph}" aria-label="${ph}" value="${esc(v || "")}"></span>${x || ""}</form>`;
const btn = (href, t, c) => `<a class="btn ${c || ""}" href="${href}">${t}${AR}</a>`;
const act = (a, t, c, x) => `<button type="button" class="btn ${c || ""}" data-act="${a}" ${x || ""}>${t}</button>`;
const sec = (c, x, s) => `<section class="sec ${c}"${s ? ` style="${s}"` : ""}>${x}</section>`;
const head = (t, x) => `<div class="sh"><h2>${t}</h2>${x || ""}</div>`;
function frame(title, o) {
    return `${o.head || ""}<div class="win enter"><div class="frame"></div>${o.rat ? '<img class="rat" src="/assets/img/rat_peek-2x.png" alt="">' : ""}<div class="bar"><span class="g"></span><b>${esc(title)}</b><span class="g"></span>${o.up ? `<a class="x" href="${o.up}" data-act="close" aria-label="Close" title="Close"><img src="/assets/img/modal_topclose_x.png" alt=""></a>` : ""}</div><div class="in">${tabs(o.tab === undefined ? where() : o.tab)}${o.body}</div><div class="side">${(o.side || [["spot", "Spotlight"], ["style", "Style"]]).map(([a, t]) => `<button type="button" data-act="${a}">${t}${AR}</button>`).join("")}</div></div>`;
}
const pageHead = (t, p, back) => `<div class="ph"><h1>${t}</h1><p>${p}</p>${(back || []).map(([s, l, w, h]) => `<span class="back" style="left:${l}%">${cut(s, w * .7, h * .7, { now: 1 })}</span>`).join("")}</div>`;

/* ------------------------------------------------------------ home */
/* Everything here, in four groups with a line on each: the foot of the home
   page, and the whole of the More tab. href "act:x" presses a button instead. */
const directory = () => {
    const n = D.rooms.filter(r => !isHall(r)).length, me = D.me ? ["Your profile", "Your mazes, scores and pets", "/player/" + (D.me.publicId ? encodeURIComponent(D.me.publicId) : "me"), "profile"] : ["Your profile", "Sign in to keep your mazes and scores", "act:signin", "profile"];
    const gs = GAMES.filter(g => !g.hide && !hid(g.id)).map(g => [g.n, g.daily ? "New every day" : live(g) ? g.s : "Coming soon", "/play/" + g.k]);
    const groups = [
        ["The archive", [["Mazes", `All ${n}, by difficulty, builder or type`, "/mazes", "mazes"], ["Events", "What's on, and every one we've kept", "/events", "events"], ["Timeline", "The mazes, year by year", "/timeline", "timeline"], ["Furni", "Find mazes by the furni in them", "/furni", "furni"], ["The Hallway", "Walk the archive, door to door", "/hallway", "hallway"]]],
        ["Games", [...gs, ["Leaderboards", "Every game's best, and all dailies together", "/leaderboards", "leaderboards"]]],
        ["Read and watch", [["What's New", "Lately added and changed", "/whats-new", "whats-new"], ["Guides", "Stuck? Start here", "/guides", "guides"], ["Articles", "Reviews, winners and stories", "/articles", "articles"], ["Year in Review", "Our 2026, in lights", "/play/review", "review"]]],
        ["People and helping out", [me, ["Players", "Look somebody up", "/players"], ["Contributors", "Who kept these mazes safe", "/contributors"], ["Missing Pieces", "Help finish the archive", "act:console:missing", "missing-pieces"], ["Add maze info", "Tell us about a maze", "act:console:info"], ["Submit an entry", "For an event that's running", "act:console:entry"], ["Contact us", "Through the Habbo Console", "act:console:contact"]]]
    ];
    return `<div class="dir">${groups.map(([h, l]) => `<div><h3>${h}</h3>${l.filter(x => !hid(x[3])).map(([t, s, u]) => { const [, a, id] = u.startsWith("act:") ? u.split(":") : [], x = `<b>${t}</b><span>${s}</span>`; return a ? `<button type="button" data-act="${a}"${id ? ` data-id="${id}"` : ""}>${x}</button>` : `<a href="${BASE}${u}">${x}</a>`; }).join("")}</div>`).join("")}</div>`;
};
const pageMore = () => ({ title: "Everything here", html: frame("Origins Maze Archive", { rat: 1, head: pageHead("Everything here", "Every page, game and tool on the site, in one place.", backs(["illusion-maze"], [[62, 58, 42]])), body: sec("", directory()) }) });
function pageHome() {
    const f = featured(), ff = faces(f).filter(cutOf);
    const hi = `<div class="hi"><div><h1><canvas class="logo" data-logo="5" data-rows="2" data-depth="3" data-route role="img" aria-label="Maze Rats"></canvas></h1><p class="lead">An archive of the mazes and maze events of Habbo Hotel: Origins, with their rooms, their builders and their furni.</p></div><a class="day" href="${mazeUrl(f)}">${ff[1] ? `<span class="c c2">${cut(ff[1], 34, 24, { now: 1, small: 1 })}</span>` : ""}<span class="c">${cut(ff[0] || face(f), 54, 40, { now: 1 })}</span><span class="lab"><i>Today's featured maze</i><b>${esc(f.title)}</b>by ${esc(makers(f)[0])}${makers(f).length > 1 ? " and others" : ""}</span></a></div>`;
    const fresh = D.rooms.filter(r => !isHall(r)).sort((a, b) => String(b.added).localeCompare(String(a.added))).slice(0, 4);
    const evs = D.events.filter(EventStatus.isUpcomingish).sort((a, b) => new Date(a.date) - new Date(b.date));
    const next = evs.find(e => EventStatus.derive(e) === "upcoming") || evs[0] || D.events.slice().sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    const also = evs.filter(e => e !== next).slice(0, 2), on = next && EventStatus.derive(next);
    const gl = (l, x) => `<div class="gl"${x || ""}>${l.join("")}</div>`, row = (u, t, s) => `<a class="card" href="${u}"><h3>${esc(t)}</h3><span class="v am">${s}${AR}</span></a>`;
    const event = !next ? "" : `<div><h2>${on === "live" ? "On now" : on === "upcoming" ? "Next event" : "Last event"}</h2><a class="card ev" href="${BASE}/event/${next.slug}">${photo(evThumb(next), 640)}<div><h3>${esc(clean(next.title))}</h3><p class="v am">${evLine(next)}${next.host ? `, by ${esc(next.host)}` : ""}</p><span class="btn y">Event details${AR}</span></div></a>${also.length ? gl(also.map(e => row(`${BASE}/event/${e.slug}`, clean(e.title), EventStatus.derive(e) === "live" ? "On now" : when(e.date).replace(/ \d+$/, ""))), ' style="margin-top:12px"') : ""}</div>`;
    const games = `<div><h2>Play</h2>${gl(GAMES.filter(g => live(g) && !hid(g.id) && g.k !== "quiz").map(g => `<a class="card play" href="${BASE}/play/${g.k}"><span class="pic"><img class="px" src="${g.art}" alt=""></span><span class="g"><h3>${g.n}</h3><span class="v">${g.daily ? "New every day" : g.s}</span></span><span class="v am">Play${AR}</span></a>`))}<p style="margin-top:14px">${btn(BASE + "/leaderboards", "Leaderboards")}</p></div>`;
    return { title: "Maze Rats", cls: "home", html: frame("Origins Maze Archive", {
        tab: "", head: hi, body:
        find("Search mazes, builders, events, furni", "", `<button class="btn">Go${AR}</button>${act("random", "Surprise me", "t")}${btn(BASE + "/mazes", "All " + D.rooms.filter(r => !isHall(r)).length + " mazes", "y")}`) +
        sec("dark duo", event + games) +
        sec("", head("New in the archive", btn(BASE + "/whats-new", "What's New")) + `<div class="news">${fresh.map(r => mazeCard(r)).join("")}</div>`) +
        sec("dark", head("Lately written", btn(BASE + "/articles", "Articles") + btn(BASE + "/guides", "Guides")) + `<div class="arts">${[...D.articles.map(x => ["article", x]), ...D.guides.map(x => ["guide", x])].sort((a, b) => String(b[1].publishedAt || "").localeCompare(String(a[1].publishedAt || ""))).slice(0, 3).map(([k, x]) => artCard(x, k)).join("")}</div>`) +
        sec("", head("Everything here") + directory())
    }) };
}

/* ------------------------------------------------------------ mazes */
const hay = r => [r.title, r.name, r.creator, r.hotel, DIFF[r.difficulty], open(r) ? "open" : "closed archived", ...(r.tags || []), r.collab ? "collab" : "", r.description].join(" ").toLowerCase();
const has = (s, q) => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => s.includes(w));
const SORT = { difficulty: "Easiest first", hardest: "Hardest first", new: "Newest", old: "Oldest", name: "Name", owner: "Builder", rooms: "Most rooms" };
const SORTER = { new: (a, b) => String(b.added).localeCompare(String(a.added)), old: (a, b) => String(a.added).localeCompare(String(b.added)), name: byName, owner: (a, b) => a.creator.localeCompare(b.creator, "en", { sensitivity: "base" }) || byName(a, b), rooms: (a, b) => pics(b).length - pics(a).length };
const mazeSubs = on => { const l = D.rooms.filter(r => !isHall(r)), n = f => l.filter(f).length; return subs([["open", `Open (${n(open)})`], ["archived", `Archived (${n(r => !open(r))})`], ["collab", `Collab (${n(r => r.collab)})`], ["done", `Completed (${n(r => walked.has(r.id))})`], ["saved", `Saved (${n(r => saved.has(r.id))})`], ["timeline", "Timeline"], ["furni", "Furni"]].filter(([k]) => !hid(k)).map(([k, t]) => [k, t, k === on])); };
function pageMazes(q) {
    const which = q.get("show") || "open", sort = SORT[q.get("sort")] ? q.get("sort") : "difficulty", text = q.get("q") || "";
    const all = D.rooms.filter(r => !isHall(r)), hall = D.rooms.find(isHall);
    const sets = { open: all.filter(open), archived: all.filter(r => !open(r)), collab: all.filter(r => r.collab), done: all.filter(r => walked.has(r.id)), saved: all.filter(r => saved.has(r.id)) };
    const f = featured(), ff = faces(f).filter(cutOf);
    const F = { d: q.get("d") || "", type: q.get("type") || "", by: q.get("by") || "" }, narrowed = F.d || F.type || F.by;
    const fits = r => (!F.d || r.difficulty === F.d) && (!F.type || (r.tags || []).includes(F.type)) && (!F.by || makers(r).includes(F.by));
    const some = f => [...new Set(all.flatMap(f))].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
    const pick = (name, label, any, opts) => `<select class="inp" name="${name}" aria-label="${label}"><option value="">${any}</option>${opts.map(([v, t]) => `<option value="${esc(v)}"${v === F[name] ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    function results() {
        const inp = $("#view input[name=q]"), t = inp ? inp.value.trim() : text;
        // Searching looks through every maze, whichever tab is showing.
        let rs = t ? all.filter(r => has(hay(r) + " " + [...new Set(Object.values(r.furni || {}).flatMap(x => x.items.map(i => i.name)))].join(" ").toLowerCase(), t)) : sets[which] || sets.open;
        rs = rs.filter(fits);
        if (!rs.length) return `<div class="sec none"><h3>${t ? "Nothing by that name" : narrowed ? "Nothing fits those choices" : which === "done" ? "None completed yet" : which === "saved" ? "None saved yet" : "None here yet"}</h3><p>${t ? "Try part of a maze's name, its builder, or a piece of furni." : which === "done" ? "Open a maze and press I've completed it." : which === "saved" ? "Open a maze and press Save for later." : ""}</p>${narrowed ? '<p style="margin-top:14px"><button type="button" class="btn y" data-act="anymaze">Clear filters</button></p>' : ""}</div>`;
        if (sort !== "difficulty" && sort !== "hardest" || t || narrowed) { rs = rs.slice().sort(SORTER[sort] || byName); return sec("", `<div class="sh line"><h2>${t || narrowed ? plural(rs.length, "maze") : SORT[sort]}</h2>${narrowed ? '<button type="button" class="btn" data-act="anymaze">Clear filters</button>' : ""}<h2 hidden></h2><i></i></div>${grid(rs)}`); }
        const bg = { easy: "tan", medium: "", hard: "teal", "very-hard": "", extreme: "deep" };
        return (sort === "hardest" ? DI.slice().reverse() : DI).map(d => { const g = rs.filter(r => r.difficulty === d).sort((a, b) => pics(b).length - pics(a).length); if (!g.length) return ""; const wide = g.slice(0, 3); return sec(bg[d], `<div class="sh line"><h2>${DIFF[d]}</h2><span class="v am">${plural(g.length, "maze")}</span><i></i></div>${grid([...wide, ...g.slice(3).sort(byName)])}`); }).join("");
    }
    return { title: "Mazes", html: frame("Origins Maze Archive", {
        rat: 1, tab: "mazes",
        head: pageHead("Mazes", `${D.rooms.filter(r => !isHall(r)).length} mazes from Habbo Hotel: Origins, kept with their rooms, their builders and their furni.`, backs(["mirage-manor", "theme-maze"], [[40, 58, 42], [66, 62, 46]])),
        body: mazeSubs(which) +
            find("Search mazes, builders or furni", text, `${pick("d", "Difficulty", "Any difficulty", DI.map(d => [d, DIFF[d]]))}${pick("type", "Type of maze", "Any type", some(r => r.tags || []).map(t => [t, t[0] + t.slice(1).toLowerCase()]))}${pick("by", "Builder", "Any builder", some(makers).map(m => [m, m]))}<select class="inp" name="sort" aria-label="Sort by">${Object.entries(SORT).map(([k, n]) => `<option value="${k}"${k === sort ? " selected" : ""}>${n}</option>`).join("")}</select>${act("random", "Surprise me", "t")}`) +
            (which === "open" && !text && !narrowed && sort === "difficulty" ? sec("dark feat", `<div class="t"><p class="v vb am" style="letter-spacing:.1em">TODAY'S FEATURED MAZE</p><h2 class="${f.title.length > 20 ? "long" : ""}">${esc(f.title)}</h2><p>${esc(GuideText.plain(f.description || "").slice(0, 220))}</p><p class="v" style="margin-top:12px">by <span class="am">${esc(f.creator)}</span></p><div class="btns">${btn(mazeUrl(f), "Open this maze", "y")}${mazeChips(f)}</div></div><a class="a a1" href="${mazeUrl(f)}" tabindex="-1" aria-hidden="true"><span class="c">${cut(ff[0], 76, 50, { now: 1 })}</span></a>${ff[1] ? `<span class="a a2">${cut(ff[1], 36, 26)}</span>` : ""}`) : "") +
            `<div id="out">${results()}</div>` +
            (hall ? sec("dark half", `<div><h2 >${esc(hall.title)}</h2><p class="v" style="margin:12px 0 26px">by <span class="am">${esc(hall.creator)}</span></p><div class="btns">${btn(BASE + "/play/hallway", "Walk the new one", "t")}${btn(mazeUrl(hall), "See the original")}</div></div><a href="${mazeUrl(hall)}" aria-label="${esc(hall.title)}" style="display:grid;place-items:center;padding:3rem 0">${cut(face(hall), 60, 40)}</a>`) : "")
    }), after() {
        live2(results);
        $$("#view .strip select").forEach(s => { s.onchange = () => query({ [s.name]: s.value === "difficulty" ? "" : s.value }, true); });
    } };
}
// Rooms rising from behind the window, for a page's head.
const backs = (slugs, at) => slugs.map((s, i) => { const r = D.rooms.find(x => x.slug === s); const c = r && faces(r).find(cutOf); return c ? [c, ...at[i]] : null; }).filter(Boolean);
// A page's own search box: results as you type, kept in the address.
function live2(results) {
    const f = $("#view form[role=search]"); if (!f) return; const i = f.q; let t = 0;
    const run = () => { const q = new URLSearchParams(location.search); if (i.value.trim()) q.set("q", i.value.trim()); else q.delete("q"); history.replaceState(history.state, "", location.pathname + (q.size ? "?" + q : "")); $("#out").innerHTML = results(); };
    i.oninput = () => { clearTimeout(t); t = setTimeout(run, 140); }; f.onsubmit = e => { e.preventDefault(); clearTimeout(t); run(); i.blur(); };
}

/* ------------------------------------------------------------ one maze */
const linkify = h => h.replace(/(^|[\s(>])(https?:\/\/[^\s<)]+)/g, (m, a, u) => `${a}<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a>`);
const write = t => { const h = GuideText.render(t || ""); return /<a /.test(h) ? h : linkify(h); };
function shotsOf(x) {
    const f = x.furni || {}, one = (g, kind, n) => ({ image: g.image, label: clean(g.label) || kind, n, kind, old: (g.oldVersions || []).filter(v => v && v.image), furni: f[g.image] ? f[g.image].items : [] });
    const out = [];
    if ((x.entrance || {}).image) out.push(one(x.entrance, "The way in"));
    pics(x).forEach((g, i) => out.push(one(g, "Room " + (i + 1), i + 1)));
    if ((x.finish || {}).image) out.push(one(x.finish, "The finish"));
    return out;
}
const titleSize = t => { const w = Math.max(...t.split(" ").map(s => s.length)); return (t.length > 24 || w > 11 ? "longer" : t.length > 16 || w > 8 ? "long" : "") + (w > 9 ? " w10" : w > 6 ? " w7" : ""); };
const SPOTS = { 1: [[56, 7, 74, 74]], 2: [[56, 5, 58, 44], [62, 40, 64, 46]], 3: [[36, 5, 50, 36], [69, 4, 52, 40], [50, 38, 74, 46]], 4: [[36, 5.4, 50, 34], [66, 4, 52, 34], [66.5, 35, 62, 46], [30, 36, 62, 44]] };
function heroArt(x, shots) {
    let f = faces(x).filter(cutOf).slice(0, 4); if (!f.length) f = faces(x).slice(0, 1);
    const seen = f.map(s => shots.findIndex(q => q.image === s));
    return (SPOTS[f.length] || []).map(([l, t, w, h], i) => `<a class="a${i === f.length - 1 ? " first" : ""}" style="left:${l}%;top:${t}rem" href="${location.pathname.replace(/\/\d+$/, "")}/${seen[i] + 1 || 1}" aria-label="Open this room"><span class="c">${cut(f[i], w, h, { now: 1 })}</span></a>`).join("");
}
function gridOf(shots, base) {
    const n = shots.length, c = n <= 8 ? "few" : n <= 24 ? "mid" : "", w = n <= 8 ? 36 : n <= 24 ? 24 : 17.8, h = n <= 8 ? 25 : n <= 24 ? 17.6 : 13.4;
    return `<div class="rooms ${c}">${shots.map(s => `<a class="rm" href="${base}/${s.i + 1}"><span class="c">${cut(s.image, w, h, { small: 1 })}</span><span class="v"><b>${s.n || esc(s.kind)}</b>${esc(s.label === s.kind || s.label === "Room " + s.n ? "" : s.label)}</span></a>`).join("")}</div>`;
}
const furniOf = x => { const m = new Map(); Object.values(x.furni || {}).forEach(f => new Set(f.items.map(i => i.className || i.name)).forEach(k => { const it = f.items.find(i => (i.className || i.name) === k); const e = m.get(k) || { it, n: 0 }; e.n++; m.set(k, e); })); return [...m.values()].sort((a, b) => b.n - a.n).map(e => e.it); };
const furniBtn = it => `<button type="button" data-act="furni" data-id="${esc(it.className || it.name)}" title="${esc(it.name)}" aria-label="${esc(it.name)}"><img src="${esc(it.sprite || it.icon)}" alt="" loading="lazy"></button>`;
const linked = x => { const ids = [x.id, x.slug]; return [...D.articles.filter(a => ids.includes(a.mazeId) || ids.includes(a.eventId)).map(a => [`${BASE}/article/${a.slug}`, a.title, "Article"]), ...D.guides.filter(g => ids.includes(g.linkId)).map(g => [`${BASE}/guide/${g.slug}`, g.title, "Guide"])]; };
const extras = x => {
    const l = linked(x), rel = (x.relatedImages || []).filter(i => i && i.image);
    return (l.length ? sec("dark", head("Read more") + `<div class="gl" style="max-width:none;margin:0;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${l.map(([u, t, k]) => `<a class="card" href="${u}"><h3>${esc(t)}</h3><span class="v am">${k}${AR}</span></a>`).join("")}</div>`) : "") +
        (rel.length ? sec("dark", head("More pictures") + `<div class="strip2">${rel.map((p, i) => `<button type="button" data-act="extra" data-id="${i}">${photo(p.image, 300)}<span class="v" style="display:block">${esc(clean(p.name))}</span></button>`).join("")}</div>`) : "") +
        (String(x.linksReferences || "").trim() ? sec("dark", head("Links") + `<div class="txt">${write(x.linksReferences)}</div>`) : "");
};
const person = (name, hotel, also) => `<div class="card by"><img class="hb" data-habbo="${esc(name)}" data-hotel="${esc(hotel || "COM")}" src="/assets/img/standins/${["f1", "f2", "f3", "m1", "m2", "m3"][hash(name) % 6]}-l.png" alt="" style="width:128px;height:220px;object-fit:none;object-position:-256px 0"><div><h3><a href="${BASE}/player/@${encodeURIComponent(name)}">${esc(name)}</a></h3>${also.length ? `<p class="v" style="margin-top:6px">Also built ${also.slice(0, 3).map(r => `<a class="am" href="${mazeUrl(r)}">${esc(r.title)}</a>`).join(", ").replace(/, ([^,]*)$/, " and $1")}${also.length > 3 ? " and " + (also.length - 3) + " more" : ""}</p>` : ""}</div></div>`;
// The builder's own Habbo in place of the stand-in, once it is known.
function habbos() {
    $$("#view img[data-habbo]").forEach(async i => { const h = await get(FN + "habbo?name=" + encodeURIComponent(i.dataset.habbo) + "&hotel=" + i.dataset.hotel, null); if (h && h.avatar && i.isConnected) { const n = new Image(); n.onload = () => { i.removeAttribute("style"); i.src = h.avatar; }; n.src = h.avatar; } });
}
function pageMaze(slug) {
    const r = D.rooms.find(x => x.slug === slug || x.id === slug); if (!r) return missing("maze", BASE + "/mazes", "All mazes");
    const base = mazeUrl(r), shots = shotsOf(r).map((s, i) => Object.assign(s, { i })), n = pics(r).length, way = shots[0] && shots[0].kind === "The way in" ? shots[0] : null;
    const desc = GuideText.plain(r.description || ""), det = String(r.details || "").replace(String(r.description || "\0"), "").trim();
    const furni = furniOf(r), wide = innerWidth < 900 ? 7 : 12;
    const people = makers(r).map(m => person(m, r.hotel, D.rooms.filter(x => x !== r && !isHall(x) && makers(x).includes(m)))).join("");
    const facts = [[open(r) ? "Open" : "Archived", open(r) ? "right now" : "no longer open"], n && [n, n === 1 ? "room pictured" : "rooms pictured"], r.difficulty && [DIFF[r.difficulty], "difficulty"], r.hotel && ["." + r.hotel, "hotel"], r.added && [opened(r.added).replace(/ (\w{3})\w+ /, " $1 ").replace(/^(\w{3})\w* (\d{4})$/, "$1 $2"), "opened"]].filter(Boolean);
    return { title: r.title, shots, base, extra: r.relatedImages, html: frame(r.title, {
        up: BASE + "/mazes", side: [["share", "Share"], ["style", "Style"]],
        body: sec("deep hero", `<div class="t"><h1 class="${titleSize(r.title)}">${esc(r.title)}</h1>${desc ? `<p>${esc(desc)}</p>` : '<p class="v">by ' + esc(r.creator) + "</p>"}<div class="btns" id="ticks">${ticks(r, base, shots)}</div><span class="chips">${r.difficulty ? `<a href="${BASE}/mazes?q=${encodeURIComponent(DIFF[r.difficulty])}">${chip(r.difficulty, DIFF[r.difficulty])}</a>` : ""}${(r.tags || []).map(t => `<a href="${BASE}/mazes?q=${encodeURIComponent(t)}">${chip("", t)}</a>`).join("")}${r.collab ? chip("", "Collab") : ""}</span></div>${heroArt(r, shots)}`) +
            `<div class="sec tan facts">${facts.map(([a, b]) => `<div><b>${esc(a)}</b>${b}</div>`).join("")}</div>` +
            sec("dark way" + (way ? "" : " solo"), (way ? `<a class="shot" href="${base}/1">${photo(way.image, 900, "data-now")}${way.old.length ? `<span class="chip old">${plural(way.old.length, "older version")}</span>` : ""}<span class="chip">${esc(way.label)}</span></a>` : "") + `<div><h2>${way ? "The way in" : "About it"}</h2><div class="txt">${write(det || (way ? "" : r.description))}</div>${people}${r.habboLink ? `<p style="margin-top:2.4rem"><a class="btn t" href="${esc(r.habboLink)}" target="_blank" rel="noopener noreferrer">Go to the room${AR}</a></p>` : ""}</div>`) +
            (furni.length ? `<div class="sec deep fi" style="padding-top:2.8rem;padding-bottom:3.2rem"><span class="v">FURNI INFO</span>${furni.slice(0, wide).map(furniBtn).join("")}${furni.length > wide ? `<button type="button" class="more" data-act="allfurni" data-id="${r.slug}">All ${furni.length}</button>` : ""}</div>` : "") +
            (n ? sec("", head(n === 1 ? "The room" : n > 2 ? "All " + n + " rooms" : "Both rooms", n > 8 ? act("oneroom", "Show me one at random", "t") : "") + gridOf(shots.filter(s => s !== way), base)) : shots.length > 1 ? sec("", head("Pictures") + gridOf(shots.filter(s => s !== way), base)) : "") + extras(r)
    }), after: habbos };
}
const ticks = (r, base, shots) => `${shots.length ? btn(`${base}/1`, shots.length > 2 ? "Walk through the rooms" : "See the pictures", "y") : ""}${isHall(r) ? "" : `<button type="button" class="btn ${walked.has(r.id) ? "t" : ""}" data-act="walked" data-id="${r.slug}" aria-pressed="${walked.has(r.id)}">${walked.has(r.id) ? "Completed" : "I've completed it"}</button><button type="button" class="btn ${saved.has(r.id) ? "t" : ""}" data-act="saved" data-id="${r.slug}" aria-pressed="${saved.has(r.id)}">${saved.has(r.id) ? "Saved" : "Save for later"}</button>`}`;
/* A tick is kept on this device and, signed in, on the account: the same
   lists, the same storage and the same address as the current site. */
function toggle(which, r) {
    const set = which === "walked" ? walked : saved, on = !set.has(r.id), k = "mazerats_" + which;
    on ? set.add(r.id) : set.delete(r.id); store.set(k, [...set]);
    if (D.me) fetch(FN + "player-data" + (on ? "" : `?${which}=${encodeURIComponent(r.id)}`), on ? { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [which]: [r.id] }) } : { method: "DELETE", credentials: "same-origin" }).catch(() => say("That didn't reach your account. It's kept on this device."));
    else { const p = new Set(store.get(k + "_pending", [])); on ? p.add(r.id) : p.delete(r.id); store.set(k + "_pending", [...p]); }
    say(on ? (which === "walked" ? "Marked as completed" : "Saved for later") : "Taken off your list");
}
const missing = (what, up, t) => ({ title: "Not found", html: frame("Lost?", { up, body: `<div class="sec none"><h2>That ${what} isn't here</h2><p style="margin:1.6rem 0 2.6rem">It may have moved, or the link may be old.</p>${btn(up, t, "y")}</div>` }) });

/* ------------------------------------------------------------ events */
const evThumb = e => e.thumb || (e.article && e.article.image) || (pics(e)[0] || {}).image || "";
const ST = { live: "On now", upcoming: "Upcoming", past: "Past", archive: "Archive" };
const evLine = e => { const s = EventStatus.derive(e); return s === "live" ? "On now" + (e.endDate ? " until " + when(e.endDate) : "") : s === "upcoming" ? when(e.date, true) : when(e.date); };
const evCard = e => { const s = EventStatus.derive(e); return `<a class="card ev" href="${BASE}/event/${e.slug}">${photo(evThumb(e), 540)}<div><h3>${esc(clean(e.title))}</h3><p class="v">${e.host ? `by <span class="am">${esc(e.host)}</span><br>` : ""}${evLine(e)}</p><span class="chips">${chip(s, ST[s])}${e.hotel ? chip("", "." + e.hotel) : ""}${pics(e).length ? chip("", plural(pics(e).length, "picture")) : ""}</span></div></a>`; };
// Two rooms from the newest events that have some, for the page's head.
const eventBacks = () => D.events.slice().sort((a, b) => new Date(b.date) - new Date(a.date)).map(e => { const c = pics(e).map(p => p.image).filter(cutOf); return c[Math.floor(c.length / 2)] || c[0]; }).filter(Boolean).slice(0, 2).map((s, i) => [s, [44, 68][i], 56, 42]);
function pageEvents(q) {
    const g = { on: [], past: [], archive: [] }; D.events.forEach(e => { const s = EventStatus.derive(e); (g[s === "live" || s === "upcoming" ? "on" : s]).push(e); });
    g.on.sort((a, b) => new Date(a.date) - new Date(b.date)); [g.past, g.archive].forEach(l => l.sort((a, b) => new Date(b.date) - new Date(a.date)));
    const which = g[q.get("show")] ? q.get("show") : g.on.length ? "on" : "past", text = q.get("q") || "";
    const results = () => {
        const i = $("#view input[name=q]"), t = i ? i.value.trim() : text;
        const es = t ? [...g.on, ...g.past, ...g.archive].filter(e => has([e.title, e.host, e.hotel, e.description, ...(e.tags || [])].join(" ").toLowerCase(), t)) : g[which];
        if (!es.length) return `<div class="sec none"><h3>${t ? "No events by that name" : "Nothing on just now"}</h3></div>`;
        if (t || which === "on") return sec("", `<div class="evs">${es.map(evCard).join("")}</div>`);
        const y = {}; es.forEach(e => (y[new Date(e.date).getUTCFullYear()] = y[new Date(e.date).getUTCFullYear()] || []).push(e));
        return sec("", Object.keys(y).sort((a, b) => b - a).map(k => `<h2 class="yr">${k}</h2><div class="evs">${y[k].map(evCard).join("")}</div>`).join(""));
    };
    return { title: "Events", html: frame("Origins Maze Archive", { rat: 1, tab: "events", head: pageHead("Events", "What's on, what's coming, and every maze event we've kept.", eventBacks()),
        body: subs([["on", `What's on (${g.on.length})`, which === "on"], ["past", `Past (${g.past.length})`, which === "past"], ...(g.archive.length ? [["archive", `Archive (${g.archive.length})`, which === "archive"]] : [])]) + find("Search events or hosts", text, act("console", "Submit an entry", "t", 'data-id="entry"')) + `<div id="out">${results()}</div>` }), after() { live2(results); } };
}
function pageEvent(slug) {
    const e = D.events.find(x => x.slug === slug || x.id === slug); if (!e) return missing("event", BASE + "/events", "All events");
    const base = `${BASE}/event/${e.slug}`, shots = shotsOf(e).map((s, i) => Object.assign(s, { i })), s = EventStatus.derive(e), t = clean(e.title), th = evThumb(e);
    const desc = String(e.description || ""), det = String(e.details || "").replace(desc || "\0", "").trim(), a = e.article && e.article.body ? e.article : null;
    const facts = [[ST[s], "status"], [when(e.date).replace(/ (\w{3})\w+ /, " $1 "), "started"], e.endDate && [when(e.endDate).replace(/ (\w{3})\w+ /, " $1 "), s === "past" || s === "archive" ? "ended" : "ends"], e.hotel && ["." + e.hotel, "hotel"], shots.length && [shots.length, "pictures"]].filter(Boolean);
    if (s === "upcoming") facts[1][1] = "starts";
    return { title: t, shots, base, extra: e.relatedImages, html: frame(t, { up: BASE + "/events", side: [["share", "Share"], ["style", "Style"]],
        body: sec("teal half", `<div><p class="v vb" style="color:var(--yel);letter-spacing:.08em;text-transform:uppercase">${evLine(e)}</p><h1 class="big" style="margin:8px 0 10px;font-size:${t.length > 26 ? 28 : 36}px;line-height:1">${esc(t)}</h1>${e.host ? `<p>Hosted by ${esc(e.host)}</p>` : ""}<div class="btns" style="margin-top:18px">${shots.length ? btn(base + "/1", "See the pictures", "y") : ""}${s === "upcoming" ? act("ics", "Add to calendar", "", `data-id="${esc(e.slug)}"`) : ""}${s === "live" || s === "upcoming" ? act("console", "Submit an entry", "", 'data-id="entry"') : ""}${e.habboLink ? `<a class="btn" href="${esc(e.habboLink)}" target="_blank" rel="noopener noreferrer">Go to the room${AR}</a>` : ""}</div></div>${th ? `<div class="evp" style="padding:5rem 0">${photo(th, 900, "data-now")}</div>` : "<div></div>"}`) +
            `<div class="sec tan facts">${facts.map(([x, y]) => `<div><b>${esc(x)}</b>${y}</div>`).join("")}</div>` +
            (desc || det ? sec("dark", `<div class="read txt">${write(desc)}${det ? write(det) : ""}</div>`) : "") +
            (shots.length ? sec("", head("Pictures") + gridOf(shots, base)) : "") +
            (a ? sec("dark", `<div class="read"><p class="v am">${esc([a.category, a.date].filter(Boolean).join(", "))}</p><h2 style="margin:8px 0 2.6rem">${esc(a.title)}</h2><div class="txt">${a.body}</div>${a.url ? `<p style="margin-top:3rem"><a class="btn" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">Read it on Habbo${AR}</a></p>` : ""}</div>`) : "") + extras(e) }) };
}

/* ------------------------------------------------------------ guides and articles */
const day = d => when(d).replace(/^NaN.*/, "");
const artCard = (a, k) => `<a class="art" href="${BASE}/${k}/${a.slug}">${photo(k === "guide" ? GuideText.thumbOf(a) : a.thumb, 400)}<h3>${esc(a.title)}</h3><p class="v am">${k === "guide" ? "Guide" : "Article"}${a.publishedAt ? ", " + day(a.publishedAt) : ""}</p></a>`;
const readTabs = on => subs([["guides", `Guides (${D.guides.length})`, on === "guides"], ["articles", `Articles (${D.articles.length})`, on === "articles"], ["whats-new", "What's New", on === "whats-new"]].filter(([k]) => !hid(k)));
function pageReads(on) {
    const g = on === "guides", ls = g ? D.guides : D.articles;
    return { title: g ? "Guides" : "Articles", html: frame("Origins Maze Archive", { rat: 1, tab: "guides", head: pageHead(g ? "Guides" : "Articles", g ? "How mazes work, and how to get through the big ones." : "Reviews, winners and stories from the mazes.", backs(["illusion-maze", "alt-maze"], [[44, 56, 42], [68, 58, 44]])),
        body: readTabs(on) + sec("", ls.length ? `<div class="evs">${ls.map(x => `<a class="card ev" href="${BASE}/${g ? "guide" : "article"}/${x.slug}">${photo(g ? GuideText.thumbOf(x) : x.thumb, 540)}<div><h3>${esc(x.title)}</h3><p class="v am">${g ? esc(x.category || "Guide") + ", " + plural((x.sections || []).length, "part") : day(x.publishedAt)}</p><p>${esc(cutWords(GuideText.plain(x.summary || ""), 150))}</p></div></a>`).join("")}</div>` : '<div class="none"><h3>None yet</h3></div>') }) };
}
const cutWords = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "…";
function pageGuide(slug) {
    const g = D.guides.find(x => x.slug === slug || x.id === slug); if (!g) return missing("guide", BASE + "/guides", "All guides");
    const ss = g.sections || [], cover = g.cover || GuideText.thumbOf(g);
    const pic = (s, c) => s.reveal && s.revealImage ? `<button type="button" class="flip" data-act="flip" aria-pressed="false">${photo(s.image, 800)}${photo(s.revealImage, 800)}<span class="chip">${esc(s.revealText || "Press to reveal")}</span></button>` : `<button type="button" data-act="zoom" data-id="${esc(abs(s.image))}" aria-label="Make the picture bigger">${photo(s.image, 800)}</button>`;
    return { title: g.title, html: frame(g.title, { up: BASE + "/guides", side: [["share", "Share"], ["style", "Style"]],
        body: sec("deep", `<div class="read" style="max-width:140rem">${cover ? photo(cover, 1400, 'data-now style="height:auto;max-height:56rem;box-shadow:7px 7px 0 rgba(0,0,0,.45)"') : ""}<p class="v am" style="margin-top:3rem">${esc(g.category || "Guide")}</p><h1>${esc(g.title)}</h1><div class="lead txt">${GuideText.render(g.summary || "")}</div>${ss.length > 2 ? `<nav class="toc" aria-label="In this guide">${ss.map((s, i) => s.heading ? `<button type="button" class="btn" data-act="part" data-id="${i}">${esc(clean(s.heading))}</button>` : "").join("")}</nav>` : ""}</div>`) +
            sec("", `<div class="read" style="max-width:140rem">${ss.map((s, i) => `<section class="step${s.image ? "" : " solo"}" id="part-${i}" style="${i ? "" : "border-top:0;padding-top:0"};scroll-margin-top:110px"><div>${s.heading ? `<h2>${esc(clean(s.heading))}</h2>` : ""}<div class="txt">${GuideText.render(s.body || "")}</div></div>${s.image ? `<div>${pic(s)}</div>` : ""}</section>`).join("")}</div>`) }) };
}
function pageArticle(slug) {
    const a = D.articles.find(x => x.slug === slug || x.id === slug); if (!a) return missing("article", BASE + "/articles", "All articles");
    const m = D.rooms.find(r => a.mazeId && [r.id, r.slug].includes(a.mazeId)), e = D.events.find(x => a.eventId && [x.id, x.slug].includes(a.eventId));
    return { title: a.title, html: frame(a.title, { up: BASE + "/articles", side: [["share", "Share"], ["style", "Style"]],
        body: sec("deep", `<div class="read" style="max-width:140rem">${a.thumb ? photo(a.thumb, 1400, 'data-now style="height:auto;max-height:60rem;box-shadow:7px 7px 0 rgba(0,0,0,.45)"') : ""}<p class="v am" style="margin-top:3rem">${day(a.publishedAt)}${a.author ? ", by " + esc(typeof a.author === "string" ? a.author : a.author.name || "") : ""}</p><h1>${esc(a.title)}</h1>${a.summary ? `<p class="lead">${esc(GuideText.plain(a.summary))}</p>` : ""}</div>`) +
            sec("", `<div class="read txt" id="art">${ArticleText.render(a.body || "", { level: 2 })}</div>`) +
            (m || e ? sec("dark", head("In this article") + `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))">${m ? mazeCard(m) : ""}${e ? evCard(e) : ""}</div>`) : "") }),
        after() { if (window.ArticleEmbeds) ArticleEmbeds.hydrate($("#art"), { embedData: a.embedData, article: a }); } };
}

/* ------------------------------------------------------------ games, the Hallway */
// id: its name on the Warren's menu card. s: the short line in lists.
const GAMES = [
    { k: "guess", id: "guess", s: "Five rooms to name", n: "Guess the Maze", d: "Five pictures a day. Name the maze each room is from.", src: "/guess", daily: 1, art: "/assets/furni/duck_0_4_a.png" },
    { k: "odd", id: "odd", s: "Spot the stray room", n: "Odd One Out", d: "Four rooms, three from one maze. Find the stray. New every day.", src: "/odd", daily: 1, art: "/assets/furni/duck_devil_0_4_a.png" },
    { k: "fallinfurni", id: "fallin-furni", s: "Sit on every seat, in order", n: "Fallin' Furni", d: "Sit on every seat before the clock runs out.", src: "/fallinfurni/play", on: "fallinFurniState", art: "/assets/furni/falling_furni_arcade_1_2_a.png" },
    { k: "purapanic", id: "pura", s: "Pure nostalgia, pure panic", n: "Pura Panic", d: "Stack the sofas, clear the rows, keep your cool.", src: "/purapanic", on: "puraPanicState", art: "/assets/img/lobby/club-sofa-2.png" },
    { k: "quiz", s: "One screen, everyone shouts", n: "Maze Quiz", d: "A quiz for a room full of rats. One screen, everyone shouts.", src: "/quiz", art: "/assets/furni/jukebox_0_4_a.png" },
    { k: "hallway", n: "The Hallway", d: "", src: "/assets/hallway/app/play.html", hide: 1, on: "hallwayState" },
    { k: "review", n: "Year in Review", d: "", src: "/review2026", hide: 1 }
];
const live = g => !g.hide && (!g.on || D.set[g.on] === undefined || D.set[g.on] === "live");
const rowOf = (p, i, end) => `<${p.id ? `a href="${BASE}/player/${encodeURIComponent(p.id)}"` : "div"} class="card"><span class="n">${i + 1}</span>${p.avatar ? `<img src="${esc(p.avatar.replace("kind=head&", "kind=head-colour&"))}" alt="" loading="lazy">` : '<img src="/assets/img/rat_peek-2x.png" alt="">'}<span class="g">${esc(p.name)}</span><span class="v am">${end}</span></${p.id ? "a" : "div"}>`;
const board = (ls, f, none) => ls && ls.length ? `<div class="board">${ls.slice(0, 10).map((p, i) => rowOf(p, i, f(p))).join("")}</div>` : `<p>${none || "Nobody yet. Be the first."}</p>`;
const gameSubs = on => subs([["games", "Play", on === "games"], ["leaderboards", "Leaderboards", on === "leaderboards"]]);
function pageGames() {
    return { title: "Games", html: frame("Origins Maze Archive", { rat: 1, head: pageHead("Games", "Two daily rounds with new pictures every day, and more that are always open."),
        body: gameSubs("games") + sec("tan", `<div class="games">${GAMES.filter(g => !g.hide && !hid(g.id)).map(g => `<a class="card game" href="${BASE}/play/${g.k}"><span class="pic"><img class="px" src="${g.art}" alt=""></span><span style="display:block"><h3 style="color:var(--cream)">${g.n}</h3><p style="color:var(--text)">${g.d}</p>${live(g) ? `<span class="btn y">${g.daily ? "Play today's" : "Play"}${AR}</span>` : chip("upcoming", "Coming soon")}</span></a>`).join("")}</div>`) }) };
}
/* Every board on one page: all dailies added together first, as the current
   site's Leaderboards window opens. */
function pageBoards(q) {
    const SPAN = { day: "Today", week: "This week", month: "This month", allTime: "All time" }, span = SPAN[q.get("show")] ? q.get("show") : "week";
    return { title: "Leaderboards", html: frame("Origins Maze Archive", { rat: 1, head: pageHead("Leaderboards", "The dailies added together, each on its own, and the best runs."),
        body: gameSubs("leaderboards") + `<div class="strip">${Object.entries(SPAN).map(([k, n]) => `<button type="button" class="btn ${k === span ? "y" : ""}" data-sub="${k}" aria-pressed="${k === span}">${n}</button>`).join("")}</div>` + sec("", `<div class="cols three" id="daily"><p>Fetching the scores…</p></div>`) + sec("dark", `<div class="cols" id="ever"></div>`) }),
        async after() {
            const [a, g, o, f, p] = await Promise.all([get(FN + "daily-scores?game=all", {}), get(FN + "guess-scores", {}), get(FN + "daily-scores?game=odd", {}), get(FN + "ff-scores", {}), get(FN + "pura-scores", {})]);
            if (!$("#daily")) return; const pts = x => x.points.toLocaleString("en-GB") + (x.points === 1 ? " point" : " points"), one = (n, l, f2) => `<div><h3>${n}</h3>${board(l, f2)}</div>`;
            // The boards rank by rounds right before points, so the rounds are shown too.
            const right = x => `${x.solved} right, ${x.points.toLocaleString("en-GB")}`;
            $("#daily").innerHTML = one("All dailies", a[span], right) + one("Guess the Maze", g[span], right) + one("Odd One Out", o[span], right);
            $("#ever").innerHTML = one("Fallin' Furni, best runs", f.top, pts) + one("Pura Panic, best runs", p.top, x => x.score.toLocaleString("en-GB") + " points");
        } };
}
const pageHall = () => ({ title: "The Hallway", html: frame("Origins Maze Archive", { rat: 1, tab: "hallway", head: pageHead("Hallway", "The whole archive as a hotel. Behind every door is a maze.", backs(["hallway", "tutorial-maze"], [[42, 58, 42], [70, 52, 42]])),
    body: `<div class="sec hall"><div><img src="/assets/img/hallway-plaque-420@2x.png" alt="The Maze Rats Hallway"><p>Walk round the archive on foot, one door at a time, and pop into the Events Gallery on the way.</p>${btn(BASE + "/play/hallway", "Step inside", "t")}</div></div>` + ((() => { const h = D.rooms.find(isHall); return h ? sec("", head("The original", btn(mazeUrl(h), "All its rooms")) + gridOf(shotsOf(h).map((s, i) => Object.assign(s, { i })).slice(0, 8), mazeUrl(h))) : ""; })()) }) });
/* A game or the Hallway, played on the full window under the new title bar.
   The games are the site's own pages in a frame. Guess, Odd and Pura Panic are
   windows on the current home page, so the page round them is hidden. */
let stage = null;
function openStage(k) {
    const g = GAMES.find(x => x.k === k); if (!g) return false; closeStage();
    const el = document.createElement("div"); el.className = "stage"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", g.n);
    el.innerHTML = `<div class="bar"><span class="g"></span><b>${g.n}</b><span class="g"></span><button type="button" class="btn" data-act="full">Full screen</button><a class="x" style="position:static" href="${BASE}/${PLAYING(k)}" data-act="close" aria-label="Close"><img src="/assets/img/modal_topclose_x.png" alt=""></a></div><div class="load wait"><div><img src="/assets/img/rat_sit3.png" alt=""><p class="v">Opening…</p></div></div><iframe title="${g.n}" allow="autoplay; fullscreen; clipboard-write"></iframe>`;
    $("#over").append(el); const fr = $("iframe", el); document.documentElement.style.overflow = "hidden";
    const onHome = ["guess", "odd", "purapanic", "review"].includes(k); let was = false;
    fr.onload = () => {
        let d; try { d = fr.contentDocument; d.location.pathname; } catch (e) { fr.classList.add("on"); return; }
        const css = d.createElement("style"); css.textContent = onHome
            ? "body>header,body>main,body>footer,.skip-link,#site-loader,.fellow-fansites{display:none!important}html,body{background:#120c07 url(/assets/img/MazeBG.png) center top/400px!important}"
            : ".site-header,.site-footer,.fellow-fansites{display:none!important}"; d.head.append(css);
        setTimeout(() => { fr.classList.add("on"); $(".wait", el)?.remove(); fr.focus(); }, 250);
    };
    fr.src = g.src;
    // Its own X was pressed: no window left in there, so this one goes too. A moment's
    // grace, for the step from "Play as a guest" to the game itself.
    let gone = 0;
    const id = onHome ? setInterval(() => {
        let up; try { const w = fr.contentWindow; if (w.document.readyState !== "complete") return; up = w.location.pathname === g.src || !!w.document.querySelector("body.modal-open, .modal-overlay.open"); } catch (e) { return; }
        if (up) { was = true; gone = 0; } else if (was && ++gone > 4) close();
    }, 300) : 0;
    stage = { el, end() { clearInterval(id); fr.src = "about:blank"; el.remove(); document.documentElement.style.overflow = ""; } };
    return true;
}
function closeStage() { if (stage) { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); stage.end(); stage = null; } }

/* ------------------------------------------------------------ people */
function pagePlayers(q) {
    const text = q.get("q") || "";
    return { title: "Players", html: frame("Players", { up: BASE, body: find("Search for a player", text, "") + `<div class="sec" id="out" style="min-height:40rem"><p>Type a name to find a player.</p></div>` }), after() {
        const f = $("#view form"), i = f.q, out = $("#out"); let t = 0, n = 0;
        const run = async () => { const v = i.value.trim(), me = ++n; history.replaceState(history.state, "", location.pathname + (v ? "?q=" + encodeURIComponent(v) : "")); if (v.length < 2) { out.innerHTML = "<p>Type a name to find a player.</p>"; return; } const r = await get(FN + "profiles?q=" + encodeURIComponent(v), {}); if (me !== n) return; const ps = r.players || []; out.innerHTML = ps.length ? `<div class="board">${ps.map(playerRow).join("")}</div>` : "<p>No player by that name.</p>"; };
        i.oninput = () => { clearTimeout(t); t = setTimeout(run, 250); }; f.onsubmit = e => { e.preventDefault(); run(); }; if (text) run(); else i.focus({ preventScroll: true });
    } };
}
const playerRow = p => `<a class="card" href="${BASE}/player/${p.id ? encodeURIComponent(p.id) : "@" + encodeURIComponent(p.habbo) + "?hotel=" + (p.hotel || "COM")}"><img src="${esc(p.avatar || "/assets/img/rat_peek-2x.png")}" alt="" loading="lazy" style="object-fit:cover;object-position:50% 12%"><span class="g">${esc(p.name || p.habbo)}</span><span class="v am">${p.id ? "" : "." + esc(p.hotel)}</span></a>`;
const petNames = { dog: "Dog", cat: "Cat", croc: "Crocodile" };
function pagePlayer(id, q) {
    const shell = b => frame("Player", { up: BASE + "/players", side: [["share", "Share"], ["style", "Style"]], body: b });
    return { title: "Player", html: shell('<div class="sec load" id="who"><div><img src="/assets/img/rat_sit3.png" alt=""><p class="v">Finding them…</p></div></div>'), async after() {
        const here = location.pathname; let p = null;
        if (id === "me") { if (!D.me) { signIn(); return; } p = await get(FN + "profiles?me=1", null); if (p && p.player) p = p.player; }
        else if (id[0] === "@") { p = await get(FN + `profiles?h=${encodeURIComponent(id.slice(1))}&hotel=${encodeURIComponent(q.get("hotel") || "COM")}`, null); if (p && p.pid) p = await get(FN + "profiles?p=" + encodeURIComponent(p.pid), null); }
        else p = await get(FN + "profiles?p=" + encodeURIComponent(id), null);
        if (location.pathname !== here) return;
        const box = $("#view .in"); if (!p || !(p.name || p.habbo)) { box.innerHTML = `<div class="sec none"><h2>No player by that name</h2><p style="margin:1.6rem 0 2.6rem">They may have changed it.</p>${btn(BASE + "/players", "Search players", "y")}</div>`; return; }
        const h = p.habbo || {}, name = p.name || h.name, done = D.rooms.filter(r => (p.walked || []).includes(r.id)), built = D.rooms.filter(r => makers(r).some(m => m.toLowerCase() === String(h.name || name).toLowerCase()));
        const fav = D.rooms.find(r => r.id === p.favourite), g = p.games || {}, gm = [];
        for (const [k, n] of [["guess", "Guess the Maze"], ["odd", "Odd One Out"]]) if (g[k] && g[k].days) gm.push([n, `${g[k].points.toLocaleString("en-GB")} points`, `${plural(g[k].days, "day")} played, best streak ${g[k].best}${g[k].place ? ", " + ord(g[k].place.rank) + " of " + g[k].place.of : ""}`]);
        if (p.ff && p.ff.points) gm.push(["Fallin' Furni", p.ff.points.toLocaleString("en-GB") + " points", `${plural(p.ff.levels, "level")}, ${ord(p.ff.rank)} best`]);
        if (p.pura && p.pura.score) gm.push(["Pura Panic", p.pura.score.toLocaleString("en-GB") + " points", `level ${p.pura.level}, ${ord(p.pura.rank)} best`]);
        document.title = name + " | Maze Rats"; $("#view .bar b").textContent = name;
        const facts = [done.length && [done.length, "mazes completed"], p.combined && p.combined.rank && [ord(p.combined.rank), "on the daily boards"], p.since && [opened(p.since).replace(/^(\w{3})\w* /, "$1 "), "joined"], h.hotel && ["." + h.hotel, h.online ? "online now" : "hotel"]].filter(Boolean);
        box.innerHTML = sec("deep", `<div class="pro">${h.avatar ? `<img class="hb" src="${esc(h.avatar)}" alt="">` : '<img class="px" src="/assets/img/rat_sit3.png" alt="">'}<div><h1>${esc(name)}</h1>${h.motto ? `<p class="v" style="margin-top:10px">${esc(h.motto)}</p>` : ""}<span class="chips">${p.earlyRat ? chip("medium", "Early Rat") : ""}${p.mazeOwner ? chip("open", "Maze builder") : ""}${p.eventHost ? chip("upcoming", "Event host") : ""}${p.contributor ? chip("", "Contributor") : ""}${p.hallwayKey ? chip("hard", "Has the key") : ""}${(p.pets || []).map(t => chip("", (petNames[t.pet] || "Pet") + ": " + (t.name || ""))).join("")}</span></div></div>`) +
            (facts.length ? `<div class="sec tan facts">${facts.map(([a, b]) => `<div><b>${esc(a)}</b>${b}</div>`).join("")}</div>` : "") +
            (built.length ? sec("", head("Built") + grid(built)) : "") +
            (gm.length ? sec("teal", head("Games") + `<div class="games">${gm.map(([n, a, b]) => `<div class="card" style="padding:2.4rem 2.8rem"><p class="v am">${n}</p><h3 style="font-size:22px;margin:6px 0">${a}</h3><p class="v">${b}</p></div>`).join("")}</div>`) : "") +
            (done.length ? sec("", head("Completed", fav ? `<span class="v">Favourite: <a class="am" href="${mazeUrl(fav)}">${esc(fav.title)}</a></span>` : "") + `<div class="rooms mid">${done.map(r => `<a class="rm" href="${mazeUrl(r)}"><span class="c">${cut(face(r), 24, 17.6, { small: 1 })}</span><span class="v">${esc(r.title)}</span></a>`).join("")}</div>`) : "") +
            (!done.length && !gm.length && !built.length ? '<div class="sec none"><h3>Nothing here yet</h3><p>Their completed mazes and scores will show here.</p></div>' : "");
    } };
}
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const signIn = () => { location.href = "/auth/discord/start?to=" + encodeURIComponent(location.pathname + location.search); };
function pageCredits() {
    return { title: "Contributors", html: frame("Contributors", { up: BASE, body: sec("", head("Who kept these safe") + `<div class="board" id="out"><p>Fetching…</p></div>`) }), async after() {
        const l = list(await get(FN + "contributors", []), "contributors"); if ($("#out")) $("#out").innerHTML = l.map(c => `<a class="card" href="${BASE}/player/@${encodeURIComponent(c.username)}"><span class="g">${esc(c.username)}</span><span class="v am opt">${esc((c.types || []).join(", "))}</span></a>`).join("") || "<p>Nobody listed yet.</p>";
    } };
}

/* ------------------------------------------------------------ furni, timeline, news, search */
let furniAll = null;
function furniture() {
    if (furniAll) return furniAll; const m = new Map();
    D.rooms.forEach(r => Object.values(r.furni || {}).forEach(f => f.items.forEach(i => { const k = i.className || i.name; if (!m.has(k)) m.set(k, Object.assign({ k, in: new Set() }, i)); m.get(k).in.add(r); })));
    return furniAll = new Map([...m].sort((a, b) => b[1].in.size - a[1].in.size || a[1].name.localeCompare(b[1].name)));
}
function pageFurni(q) {
    let n = 80; const text = q.get("q") || "";
    const results = () => { const i = $("#view input[name=q]"), t = i ? i.value.trim() : text, l = [...furniture().values()].filter(f => !t || has((f.name + " " + f.className + " " + f.motto).toLowerCase(), t)); return l.length ? sec("", `<div class="sh line"><h2>${plural(l.length, "piece")}</h2><i></i></div><div class="furni">${l.slice(0, n).map(f => `<button type="button" class="card" data-act="furni" data-id="${esc(f.k)}"><span class="pic"><img src="${esc(f.sprite || f.icon)}" alt="" loading="lazy"></span><span class="v" style="display:block">${esc(f.name)}</span><span class="v am opt">${plural(f.in.size, "maze")}</span></button>`).join("")}</div>${l.length > n ? `<p style="margin-top:3.4rem;text-align:center"><button type="button" class="btn y" id="more">Show more</button></p>` : ""}`) : '<div class="sec none"><h3>No furni by that name</h3></div>'; };
    return { title: "Furni", html: frame("Origins Maze Archive", { rat: 1, head: pageHead("Furni", "Press a piece to see which mazes it is in.", backs(["alt-maze"], [[64, 56, 42]])), body: mazeSubs("furni") + find("Search furni", text, "") + `<div id="out">${results()}</div>` }), after() { live2(() => (n = 80, results())); $("#out").onclick = e => { if (e.target.id === "more") { n += 160; $("#out").innerHTML = results(); } }; } };
}
function pageTimeline() {
    const y = {}; D.rooms.filter(r => r.added && !isHall(r)).sort(SORTER.new).forEach(r => (y[r.added.slice(0, 4)] = y[r.added.slice(0, 4)] || []).push(r));
    return { title: "Timeline", html: frame("Origins Maze Archive", { rat: 1, head: pageHead("Timeline", "Every maze by the year it opened, newest first.", backs(["mirage-manor"], [[64, 56, 42]])), body: mazeSubs("timeline") + sec("", Object.keys(y).sort((a, b) => b - a).map(k => `<h2 class="yr">${k}</h2><div class="log">${y[k].map(r => `<a class="card" href="${mazeUrl(r)}"><span class="pic">${cut(face(r), 17, 10, { small: 1 })}</span><span class="g"><h3>${esc(r.title)}</h3><span class="v">by <span class="am">${esc(r.creator)}</span></span></span><span class="v opt">${opened(r.added)}</span></a>`).join("")}</div>`).join("")) }) };
}
function pageNews() {
    const at = t => { const [k, s] = String(t || "").split(":"); const x = (k === "maze" ? D.rooms : k === "event" ? D.events : k === "guide" ? D.guides : k === "article" ? D.articles : []).find(o => o.id === s || o.slug === s); return x ? { u: `${BASE}/${k}/${x.slug}`, t: clean(x.title || x.name), p: k === "maze" ? cut(face(x), 17, 10, { small: 1 }) : photo(k === "event" ? evThumb(x) : k === "guide" ? GuideText.thumbOf(x) : x.thumb, 180) } : null; };
    const ls = [...D.posts.filter(p => !p.hidden).map(p => { const x = at(p.target); return { d: p.day, t: p.title || (x && x.t) || "News", s: p.text, u: x ? x.u : p.link ? here(p.link) || p.link : "", p: x ? x.p : p.image ? photo(p.image, 180) : "" }; }),
        ...D.articles.map(a => ({ d: String(a.publishedAt).slice(0, 10), t: a.title, s: "New article", u: `${BASE}/article/${a.slug}`, p: photo(a.thumb, 180) })), ...D.guides.filter(g => g.publishedAt).map(g => ({ d: String(g.publishedAt).slice(0, 10), t: g.title, s: "New guide", u: `${BASE}/guide/${g.slug}`, p: photo(GuideText.thumbOf(g), 180) }))].sort((a, b) => String(b.d).localeCompare(String(a.d)));
    return { title: "What's New", html: frame("Origins Maze Archive", { rat: 1, head: pageHead("What's New", "Mazes, events, guides and articles, as they went up.", backs(["illusion-maze"], [[64, 56, 42]])), body: readTabs("whats-new") + sec("", `<div class="log">${ls.map(n => `<${n.u ? `a href="${esc(n.u)}"` : "div"} class="card">${n.p ? `<span class="pic">${n.p}</span>` : ""}<span class="g"><h3>${esc(n.t)}</h3><p style="white-space:pre-line">${esc(GuideText.plain(n.s || ""))}</p></span><span class="v am opt">${opened(n.d)}</span></${n.u ? "a" : "div"}>`).join("")}</div>`) }) };
}
function pageSearch(q) {
    const t = (q.get("q") || "").trim();
    const some = (h, l) => l.length ? sec("", head(h) + l) : "";
    const ms = t ? D.rooms.filter(r => has(hay(r), t)) : [], es = t ? D.events.filter(e => has([e.title, e.host, e.description].join(" ").toLowerCase(), t)) : [], rd = t ? [...D.guides.map(g => ["guide", g]), ...D.articles.map(a => ["article", a])].filter(([, x]) => has((x.title + " " + (x.summary || "")).toLowerCase(), t)) : [], fs = t ? [...furniture().values()].filter(f => has((f.name + " " + f.className).toLowerCase(), t)) : [];
    return { title: "Search", html: frame("Search", { up: BASE, body: find("Find a maze, a builder or a piece of furni", t, `<button class="btn">Go${AR}</button>`) +
        (ms.length ? some("Mazes", grid(ms)) : "") + (fs.length ? some("Furni", `<div class="furni">${fs.slice(0, 18).map(f => `<button type="button" class="card" data-act="furni" data-id="${esc(f.k)}"><span class="pic"><img src="${esc(f.sprite || f.icon)}" alt="" loading="lazy"></span><span class="v" style="display:block">${esc(f.name)}</span></button>`).join("")}</div>${fs.length > 18 ? `<p style="margin-top:2.4rem">${btn(BASE + "/furni?q=" + encodeURIComponent(t), "All " + fs.length)}</p>` : ""}`) : "") + (es.length ? some("Events", `<div class="evs">${es.map(evCard).join("")}</div>`) : "") + (rd.length ? some("To read", `<div class="gl" style="margin:0">${rd.map(([k, x]) => `<a class="card" href="${BASE}/${k}/${x.slug}"><h3>${esc(x.title)}</h3><span class="v am">Read${AR}</span></a>`).join("")}</div>`) : "") +
        '<div id="ppl"></div>' + (!(ms.length + es.length + rd.length + fs.length) ? `<div class="sec none" id="nil"><h3>${t ? "Nothing in the archive by that name" : "What are you after?"}</h3></div>` : "") }), async after() {
            const f = $("#view form"); f.onsubmit = e => { e.preventDefault(); go(`${BASE}/search?q=${encodeURIComponent(f.q.value.trim())}`, { replace: true }); };
            if (t.length > 1) { const r = await get(FN + "profiles?q=" + encodeURIComponent(t), {}); if ((r.players || []).length && $("#ppl")) { $("#ppl").innerHTML = sec("", head("Players") + `<div class="board">${r.players.slice(0, 8).map(playerRow).join("")}</div>`); $("#nil")?.remove(); } } else f.q.focus({ preventScroll: true });
        } };
}

/* ------------------------------------------------------------ things over the page */
const say = t => { const s = $("#say"); s.textContent = ""; setTimeout(() => { s.textContent = t; }, 30); };
let top = null;
function over(html, cls, o) {
    shut(); const back = document.activeElement, el = document.createElement("div"); el.className = "shade " + (cls || ""); el.innerHTML = html; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); $("#over").append(el);
    const bars = innerWidth - document.documentElement.clientWidth; document.documentElement.style.overflow = "hidden"; document.body.style.paddingRight = bars ? bars + "px" : "";
    $$("body > :not(#over):not(script)").forEach(x => { x.inert = true; });
    top = { el, o: o || {}, end() { el.remove(); if (!stage) document.documentElement.style.overflow = ""; document.body.style.paddingRight = ""; $$("body > *").forEach(x => { x.inert = false; }); if (back && back.isConnected) back.focus({ preventScroll: true }); if (this.o.end) this.o.end(); } };
    el.addEventListener("mousedown", e => { if (e.target === el) leave(); }); ($("[data-first]", el) || $("button,a", el))?.focus({ preventScroll: true }); return el;
}
function shut() { if (top) { const t = top; top = null; t.end(); } }
// Closing by hand: a picture has its own address, so that one goes back.
const leave = () => { if (!top) return; if (top.o.close) top.o.close(); else shut(); };
const pop = (title, body, cls, o) => { const el = over(`<div class="pop"><button type="button" class="close" data-act="shut" data-first aria-label="Close"><img src="/assets/img/modal_topclose_x.png" alt=""></button>${title ? `<h2>${title}</h2>` : ""}${body}</div>`, cls, o); return el; };
function spot() {
    const now = Date.now(), on = D.events.filter(EventStatus.isUpcomingish).sort((a, b) => new Date(a.date) - new Date(b.date));
    const s = (D.set.spotlights || []).filter(x => x.spotlight !== false && (!x.spotlightFrom || new Date(x.spotlightFrom) <= now) && (!x.spotlightUntil || new Date(x.spotlightUntil) >= now)), f = featured();
    pop("Spotlight", `<div style="display:grid;gap:16px;margin-top:18px">${on.map(evCard).join("")}${s.map(x => `<a class="card ev" href="${esc(here(x.link) || x.link || "#")}">${x.thumb ? photo(x.thumb, 420) : ""}<div><h3>${esc(x.name)}</h3></div></a>`).join("")}<a class="card ev" href="${mazeUrl(f)}"><div><p class="v am">Today's featured maze</p><h3>${esc(f.title)}</h3></div></a></div>`, "drawer");
}
// The looks. A seasonal skin joins this list with its own html[data-look] styles.
const LOOKS = [["0", "Classic", "The archive as you know it"], ["1", "Dark", "The same rooms with the lights down"]];
function style() {
    const on = document.documentElement.hasAttribute("data-dark") ? "1" : "0";
    pop("Style", `<div class="list">${LOOKS.map(([k, n, d]) => `<button type="button" data-act="look" data-id="${k}" aria-pressed="${k === on}">${n}<span>${k === on ? "On" : d}</span></button>`).join("")}</div>`);
}
function furniPop(k) {
    const f = furniture().get(k); if (!f) return; const rs = [...f.in].sort(byName);
    pop("", `<div class="big1"><img src="${esc(f.icon || f.sprite)}" alt=""><div><h2>${esc(f.name)}</h2>${f.motto ? `<p style="margin-top:6px">${esc(f.motto)}</p>` : ""}<p class="v am" style="margin-top:6px">${esc(f.className)}</p></div></div><p class="v">In ${plural(rs.length, "maze")}</p><div class="list">${rs.map(r => `<a href="${mazeUrl(r)}">${esc(r.title)}<span>${plural(Object.values(r.furni).filter(x => x.items.some(i => (i.className || i.name) === k)).length, "room")}</span></a>`).join("")}${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">See it on FurniIndex<span>${AR}</span></a>` : ""}</div>`);
}
/* The picture viewer. Each picture has its own address (…/maze/<name>/<number>),
   so one can be shared, and Back closes it. */
function viewer(P, i) {
    const S = P.shots; i = Math.max(0, Math.min(S.length - 1, i)); let v = -1;
    const draw = () => {
        const s = S[i], im = v < 0 ? s : s.old[v], el = $(".view");
        $("h2", el).textContent = im.label ? clean(im.label) : s.label; $(".cnt", el).textContent = `${i + 1} of ${S.length}`;
        const pane = $(".pane", el); $$("img.pc,video", pane).forEach(x => x.remove());
        const n = document.createElement(isFilm(im.image) ? "video" : "img"); n.className = "pc"; n.src = abs(im.image); if (n.tagName === "VIDEO") n.controls = true; else n.alt = clean(im.label) || s.label; pane.prepend(n);
        $(".vb2", el).innerHTML = (s.old.length ? `<button type="button" class="btn ${v < 0 ? "y" : ""}" data-v="-1">Now</button>${s.old.map((o, k) => `<button type="button" class="btn ${v === k ? "y" : ""}" data-v="${k}">${esc(clean(o.label) || "Older")}</button>`).join("")}` : "") + (v < 0 ? s.furni.map(f => `<button type="button" class="fc" data-act="furni2" data-id="${esc(f.className || f.name)}"><img src="${esc(f.icon || f.sprite)}" alt="" loading="lazy">${esc(f.name)}</button>`).join("") : "");
        [i + 1, i - 1].forEach(k => { if (S[k] && !isFilm(S[k].image)) new Image().src = abs(S[k].image); });
    };
    const step = d => { i = (i + d + S.length) % S.length; v = -1; history.replaceState(history.state, "", `${P.base}/${i + 1}`); draw(); };
    const el = over(`<div class="view"><div class="vt"><h2></h2><span class="v am cnt"></span><button type="button" class="btn" data-act="shut" data-first>Close</button></div><div class="pane"><button type="button" class="nav p" aria-label="Previous picture">${AR}</button><button type="button" class="nav n" aria-label="Next picture">${AR}</button></div><div class="vb2"></div></div>`, "", { close: up, step });
    $(".nav.p", el).onclick = () => step(-1); $(".nav.n", el).onclick = () => step(1);
    $(".vb2", el).onclick = e => { const b = e.target.closest("[data-v]"); if (b) { v = +b.dataset.v; draw(); } };
    let x0 = null; const pane = $(".pane", el); pane.addEventListener("touchstart", e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true }); pane.addEventListener("touchend", e => { if (x0 === null) return; const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 50) step(d < 0 ? 1 : -1); x0 = null; });
    draw();
}
const zoom = (src, label) => over(`<div class="view"><div class="vt"><h2>${esc(label || "")}</h2><button type="button" class="btn" data-act="shut" data-first>Close</button></div><div class="pane" style="padding-bottom:20px"><img src="${esc(abs(src))}" alt=""></div></div>`);
/* The Habbo Console is the site's own, untouched: the current home page in a
   clear frame over this one, with everything but the console hidden. */
let con = null;
function habboConsole(page) {
    if (con) return; shut(); say("Opening the console");
    const f = document.createElement("iframe"); f.className = "conframe"; f.title = "Habbo Console"; f.style.visibility = "hidden"; f.allow = "clipboard-write"; $("#over").append(f); con = f; document.body.style.cursor = "progress";
    const end = () => { document.body.style.cursor = ""; f.remove(); con = null; };
    let tries = 0; const wait = setInterval(() => {
        let w, d; try { w = f.contentWindow; d = w.document; } catch (e) { clearInterval(wait); return end(); }
        if (++tries > 240) { clearInterval(wait); end(); say("The console didn't open. Try again in a minute."); return; }
        if (!w.MazeConsole || !d.getElementById("console-modal")) return;
        clearInterval(wait); const st = d.createElement("style"); st.textContent = "html,body{background:transparent!important;visibility:visible!important;overflow:hidden!important}body>*:not(#console-modal){display:none!important}#console-modal,#console-modal *{visibility:visible}"; d.head.append(st);
        w.MazeConsole.open(page || undefined); if (innerWidth > 900) { const c = d.getElementById("console-modal"), b = $(".top .con").getBoundingClientRect(); c.style.left = Math.round(b.left) + "px"; c.style.top = Math.round($(".top").getBoundingClientRect().bottom + 12) + "px"; } // under its button
        f.style.visibility = ""; document.body.style.cursor = ""; f.focus();
        d.addEventListener("console:close", () => setTimeout(end, 0)); d.addEventListener("mousedown", e => { if (!e.target.closest("#console-modal")) end(); });
    }, 100);
    f.src = "/home";
}
function calendar(e) {
    const f = d => new Date(d).toISOString().replace(/[-:]|\.\d+/g, ""), t = s => String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
    const s = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Maze Rats//EN", "BEGIN:VEVENT", "UID:" + e.slug + "@mazerats.net", "DTSTAMP:" + f(Date.now()), "DTSTART:" + f(e.date), "DTEND:" + f(e.endDate || +new Date(e.date) + 72e5), "SUMMARY:" + t(clean(e.title)), "URL:https://mazerats.net/event/" + e.slug, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "text/calendar" })); a.download = e.slug + ".ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// The current site's address for this page: the one that works for anybody else.
const publicUrl = () => "https://mazerats.net" + (location.pathname.replace(BASE, "").replace(/\/player\/(?!@)/, "/profile/").replace(/^(\/(?:maze|event)\/[^/]+)\/\d+$/, "$1") || "/");
async function share() { const u = publicUrl(); try { if (navigator.share && innerWidth < 900) return await navigator.share({ title: document.title, url: u }); await navigator.clipboard.writeText(u); pop("Link copied", `<p style="margin-top:12px;overflow-wrap:anywhere">${esc(u)}</p>`); } catch (e) { if (e && e.name === "AbortError") return; pop("Share this page", `<p style="margin-top:12px;overflow-wrap:anywhere">${esc(u)}</p>`); } }

/* ------------------------------------------------------------ addresses */
// A link to the current site, as its page here; "" for one this site has no page for.
function here(u) {
    let l; try { l = new URL(u, location.origin); } catch (e) { return ""; }
    if (l.origin !== location.origin && !/^(www\.)?mazerats\.net$/.test(l.hostname)) return "";
    const p = l.pathname.replace(/\/$/, ""), m = /^\/(maze|event|guide|article)\/([^/]+)/.exec(p);
    if (m) return `${BASE}/${m[1]}/${m[2]}`; if (p.startsWith(BASE)) return p + l.search;
    if (/^\/(guess|odd|fallinfurni|purapanic|quiz|hallway)$/.test(p)) return `${BASE}/play${p}`;
    return { "": BASE, "/home": BASE, "/timeline": BASE + "/timeline", "/furni": BASE + "/furni", "/news": BASE + "/whats-new", "/profiles": BASE + "/players", "/review2026": BASE + "/play/review", "/guides": BASE + "/guides", "/articles": BASE + "/articles", "/events": BASE + "/events", "/mazes": BASE + "/mazes" }[p] || "";
}
const ROUTES = { "": pageHome, mazes: pageMazes, events: pageEvents, guides: () => pageReads("guides"), articles: () => pageReads("articles"), games: pageGames, hallway: pageHall, players: pagePlayers, contributors: pageCredits, more: pageMore, leaderboards: pageBoards, furni: pageFurni, timeline: pageTimeline, "whats-new": pageNews, search: pageSearch };
const ONE = { maze: pageMaze, event: pageEvent, guide: pageGuide, article: pageArticle, player: pagePlayer };
const PLAYING = k => k === "hallway" ? "hallway" : k === "review" ? "more" : "games";
let P = null, key = null, idx = (history.state && history.state.i) || 0;
const spots = {};      // where each step of the visit was scrolled to
function draw(opt) {
    const parts = location.pathname.replace(/\/$/, "").split("/").slice(2).map(s => { try { return decodeURIComponent(s); } catch (e) { return s; } }), q = new URLSearchParams(location.search);
    let [a = "", b, c] = parts, play = null; if (a === "play") { play = b; a = PLAYING(b); b = c = undefined; }
    const k = a + "/" + (b || "") + (ONE[a] ? "" : "?" + q);
    shut(); closeStage();
    if (k !== key || opt.force) {
        // The page under a game or a picture stays as it is, so closing one lands where you were.
        if (!(play && P && key && key.startsWith(a + "/"))) {
            key = k; P = ONE[a] && b ? ONE[a](b, q) : ROUTES[a] ? ROUTES[a](q) : missing("page", BASE, "Back to the lobby");
            const v = $("#view"); v.className = P.cls || ""; v.innerHTML = P.html; MazeLogo.all(v); document.title = P.title === "Maze Rats" ? P.title : P.title + " | Maze Rats"; if (P.after) P.after();
            nav(a); if (opt.y !== undefined) scrollTo(0, opt.y); else if (!opt.keep) scrollTo(0, 0);
            if (opt.focus) v.focus({ preventScroll: true });
        }
    }
    if (play && !openStage(play)) return go(BASE + "/games", { replace: true });
    if (c && P.shots && P.shots.length) viewer(P, (parseInt(c, 10) || 1) - 1);
}
function go(u, o) {
    o = o || {}; spots[idx] = scrollY;
    if (o.replace) history.replaceState({ i: idx }, "", u); else { idx++; history.pushState({ i: idx }, "", u); }
    draw({ focus: !o.keep, keep: o.keep });
}
addEventListener("popstate", e => { spots[idx] = scrollY; idx = (e.state && e.state.i) || 0; draw({ y: spots[idx] || 0 }); });
// Up a level: back if this visit came from there, else to the list itself.
function up() {
    if (idx > 0) return history.back();
    go(P && P.base && location.pathname !== P.base ? P.base : stage ? `${BASE}/${key.split("/")[0]}` : ($("#view .bar .x") || {}).pathname || BASE, { replace: true });
}
const close = () => up();
const query = (o, keep) => { const q = new URLSearchParams(location.search); for (const k in o) o[k] ? q.set(k, o[k]) : q.delete(k); go(location.pathname + (q.size ? "?" + q : ""), { replace: true, keep }); };
function nav(a) {
    const s = where();
    $(".phone").innerHTML = TABS.filter(t => t[0] !== "guides" && t[0] !== "hallway").map(([k, n, i]) => `<a href="${BASE}${k ? "/" + k : ""}" class="${k === s || k === "more" && (s === "guides" || s === "hallway") ? "on" : ""}"${k === s ? ' aria-current="page"' : ""}><img src="${i}" alt="">${n}</a>`).join("");
}

const ACT = {
    console: t => habboConsole(t.dataset.id), anymaze: () => query({ d: "", type: "", by: "" }, true), spot, style, share, shut: leave, close,
    look: t => { const on = t.dataset.id === "1"; document.documentElement.toggleAttribute("data-dark", on); try { localStorage.setItem("mazerats_rebuild_dark", on ? "1" : "0"); } catch (e) { /* private window */ } style(); },
    random: () => { const l = D.rooms.filter(r => open(r) && !isHall(r)); go(mazeUrl(l[Math.random() * l.length | 0])); },
    oneroom: () => go(`${P.base}/${1 + (Math.random() * P.shots.length | 0)}`), furni: t => furniPop(t.dataset.id), furni2: t => { const id = t.dataset.id; furniPop(id); },
    allfurni: t => { const r = D.rooms.find(x => x.slug === t.dataset.id); pop(`Furni in ${esc(r.title)}`, `<div class="fi" style="margin-top:18px">${furniOf(r).map(furniBtn).join("")}</div>`); },
    walked: t => { const r = D.rooms.find(x => x.slug === t.dataset.id); toggle("walked", r); again(r, "walked"); }, saved: t => { const r = D.rooms.find(x => x.slug === t.dataset.id); toggle("saved", r); again(r, "saved"); },
    ics: t => calendar(D.events.find(e => e.slug === t.dataset.id)), extra: t => { const p = P.extra.filter(i => i && i.image)[+t.dataset.id]; zoom(p.image, clean(p.name)); }, zoom: t => zoom(t.dataset.id), signin: signIn,
    flip: t => t.setAttribute("aria-pressed", t.classList.toggle("on")), part: t => $("#part-" + t.dataset.id).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }),
    full: () => document.fullscreenElement ? document.exitFullscreen() : stage && stage.el.requestFullscreen && stage.el.requestFullscreen().catch(() => {})
};
const again = (r, a) => { $("#ticks").innerHTML = ticks(r, P.base, P.shots); $(`#ticks [data-act=${a}]`).focus({ preventScroll: true }); };
document.addEventListener("click", e => {
    if (e.target.closest("[data-raw]")) { e.preventDefault(); $("#view").focus(); return; }
    const t = e.target.closest("[data-act]"), plain = !(e.ctrlKey || e.metaKey || e.shiftKey || e.button);
    if (t && plain) { e.preventDefault(); return ACT[t.dataset.act](t); }
    const s = e.target.closest("[data-sub]");
    if (s) { const k = s.dataset.sub; if (["guides", "articles", "whats-new", "timeline", "furni", "games", "leaderboards"].includes(k)) return go(`${BASE}/${k}`); if (["open", "archived", "collab", "done", "saved"].includes(k) && !/mazes$/.test(location.pathname)) return go(`${BASE}/mazes?show=${k}`); return query({ show: k, q: "" }, true); }
    const a = e.target.closest("a[href]"); if (!a || !plain) return;
    if (a.dataset.consolePage) { e.preventDefault(); return habboConsole(a.dataset.consolePage); }
    const u = here(a.href); if (!u || a.hasAttribute("download")) return; e.preventDefault(); go(u);
});
document.addEventListener("submit", e => { if (!e.defaultPrevented && e.target.closest("#view, .seek")) { e.preventDefault(); go(`${BASE}/search?q=${encodeURIComponent(e.target.q.value.trim())}`); } });
addEventListener("keydown", e => {
    if (e.key === "Escape") { if (con) { con.remove(); con = null; } else if (top) leave(); else if (stage) close(); }
    if (top && top.o.step && !e.altKey && !e.ctrlKey) { if (e.key === "ArrowRight") top.o.step(1); if (e.key === "ArrowLeft") top.o.step(-1); }
});
history.scrollRestoration = "manual";

/* ------------------------------------------------------------ start */
function bar() {
    const m = D.me; $("#me").innerHTML = m ? `<a class="pill me" href="${BASE}/player/${m.publicId ? encodeURIComponent(m.publicId) : "me"}"><img src="${esc(m.head || "/assets/img/rat_sit3.png")}" alt="">${esc(m.nickname || m.name || "You")}</a>` : '<button type="button" class="pill s" data-act="signin">Sign in</button>';
    const e = D.events.filter(EventStatus.isUpcomingish).sort((a, b) => new Date(a.date) - new Date(b.date)), n = e.find(x => EventStatus.derive(x) === "upcoming") || e[0], u = $("#up");
    if (n) { u.href = `${BASE}/event/${n.slug}`; u.innerHTML = `<i>${EventStatus.derive(n) === "live" ? "On now" : "Next event"}</i><b>${esc(clean(n.title))}</b>${EventStatus.derive(n) === "live" ? "Until " + when(n.endDate) : when(n.date, true)}`; } else { u.href = BASE + "/events"; u.innerHTML = "<i>Events</i><b>See what's been on</b>"; }
}
const SITES = [["Bobba.me", "https://bobba.me/"], ["DuckieWorld", "https://duckieworld.com/"], ["FranklyOrigins", "https://franklyorigins.net/"], ["FurniIndex", "https://furniindex.com/"], ["HabboBase", "https://habbobase.com/"], ["HabboFishing", "https://habbofishing.com/"], ["HabboGardening", "https://habbogardening.com/"], ["HabboPets", "https://habbopets.com/"], ["Leet.show", "https://leet.show/"], ["Liminal Labyrinth", "https://liminallabyrinth.quest/"], ["RockHabbo", "https://rockhabbo.com/"], ["solochef.io", "https://solochef.io/"]];
$("#foot").innerHTML = `<nav aria-label="Pages">${[["Mazes", "mazes"], ["Events", "events"], ["Guides", "guides"], ["Articles", "articles"], ["What's New", "whats-new"], ["Games", "games"], ["Leaderboards", "leaderboards"], ["Players", "players"], ["Everything here", "more"]].map(([n, u]) => `<a href="${BASE}/${u}">${n}</a>`).join(" <span>·</span> ")}</nav><b>Fellow Fansites</b>${SITES.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(" <span>·</span> ")}<p>Maze Rats is a fan archive of Habbo Hotel: Origins mazes, and isn't run by Sulake. <button type="button" data-act="console" data-id="privacy" style="text-decoration:underline">Privacy</button></p>`;
$("#view").innerHTML = '<div class="load"><div><img src="/assets/img/rat_sit3.png" alt=""><p class="v">Finding the way in…</p></div></div>';
history.replaceState({ i: idx }, "", location.href);
(async () => {
    const [rooms, events, guides, articles, news, set, me, cuts, picks] = await Promise.all([Api.getRooms(), Api.getEvents(), get(FN + "guides", []), get(FN + "articles", []), get(FN + "whats-new", {}), get(FN + "settings", {}), get(FN + "discord-auth?me=1", {}), get("/rebuild-site/cut/index.json", {}), get("/rebuild-site/picks.json", {})]);
    const newest = (a, b) => String(b.publishedAt || "").localeCompare(String(a.publishedAt || ""));
    Object.assign(D, { rooms: (rooms || []).map(r => Object.assign({}, r, { title: clean(r.name), slug: r.slug || r.id, status: r.status || "open" })), events: (events || []).map(e => Object.assign({}, e, { slug: e.slug || e.id })), guides: list(guides, "guides").sort(newest), articles: list(articles, "articles").sort(newest), posts: list(news, "posts"), set: set || {}, me: me && me.player || null, cuts, picks });
    bar(); draw({});
    if (D.me) {
        const s = await get(FN + "player-data", null);
        if (s) { (s.walked || []).forEach(i => walked.add(i)); (s.saved || []).forEach(i => saved.add(i)); }
        const p = await get(FN + "profiles?me=1", null); const a = p && ((p.player || p).habbo || {}).avatar; if (a) { D.me.head = a; bar(); }
    }
})().catch(e => { console.error(e); $("#view").innerHTML = '<div class="load"><div><h2>The archive didn\'t open</h2><p style="margin-top:14px">Check that the local site is running, then reload.</p></div></div>'; });
})();
