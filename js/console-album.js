/* AN ALBUM IN THE CONSOLE'S EVENT SUBMISSION (11 Dec 2026, the owner's): many
   pictures for the events the Warren sets to take them, and the links of
   the albums sent before. js/console.js owns the form and calls this for its
   picture part; netlify/functions/event-albums.js takes them, one a request.

   A picture's little copy, for the grid here and on the album's own page, is
   made as it is chosen: forty full-size screenshots drawn at once is more than
   a phone can hold.

   A send that fails part way keeps its draft, so Send again carries on with
   the pictures that hadn't gone. Any change to the form starts a new one.

   WHEN IT WAS SENT is the server's clock as `start` reached it (24 Dec 2026,
   the owner's: the fastest go by when Send was pressed), so `start` goes out
   first, before any picture is read. Send again keeps that time: the draft,
   or the press's `ref` if even the answer to `start` was lost. A change to
   the pictures or the name drops both, and is a new press. */
(function () {
    "use strict";
    const box = document.getElementById("console-entry-album");
    const mineBox = document.getElementById("console-entry-mine");
    if (!box || !mineBox || typeof Api === "undefined") return;

    const FN = "/.netlify/functions/event-albums";
    // The last two are a JPEG's name on some Windows set-ups; the bytes decide.
    const TYPES = ["image/png", "image/jpeg", "image/jpg", "image/pjpeg"];
    const EXTENSION = /\.(png|jpe?g)$/i;
    const SMALL_SIDE = 480, SMALL_MAX = 110 * 1024;
    const AT_ONCE = 3, TRIES = 3;
    const KEPT = "mazerats_albums_sent";

    const input = box.querySelector("input[type=file]");
    // The drop box's words (16 Dec 2026): the input under them is the control.
    const addBtn = box.querySelector("#console-entry-add");
    const countEl = box.querySelector("#console-entry-count");
    const grid = box.querySelector("#console-entry-grid");

    let max = 0;
    let pictures = [];              // [{ file, small: Promise<{ blob, url }>, tile }]
    let draft = null;               // { name, id, secret, sent: Set }
    let press = null;               // { name, ref, at }: Send pressed, `start` not answered yet
    const anew = () => { draft = null; press = null; };
    let sending = false, closed = false;
    // The server's two hours for a draft (event-albums.js DRAFT_MS), a little short.
    const DRAFT_MS = 115 * 60 * 1000;
    let changed = () => {};
    let counted = () => {};

    const wait = ms => new Promise(r => setTimeout(r, ms));
    const plural = n => `${n} picture${n === 1 ? "" : "s"}`;
    // Worded for a finger or a mouse, whichever this device is used with (26 Dec 2026, the owner's).
    const touch = () => window.matchMedia("(pointer: coarse)").matches;
    const linkOf = token => `${location.origin}/submission/${token}`;

    // ------------------------------------------------------- choosing them

    // By its first bytes, as the server does: a WebP named .png is said now, not mid-send.
    async function checkKind(file) {
        const b = new Uint8Array(await new Response(file.slice(0, 4)).arrayBuffer());
        if (!(b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) && !(b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)) throw new Error("Not a PNG or JPG.");
    }

    async function makeSmall(file) {
        await checkKind(file);
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            const scale = Math.min(1, SMALL_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
            const cv = document.createElement("canvas");
            cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
            cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
            const ctx = cv.getContext("2d");
            ctx.fillStyle = "#ffffff";          // a JPEG has no transparency
            ctx.fillRect(0, 0, cv.width, cv.height);
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, cv.width, cv.height);
            const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.85));
            return { blob, url: URL.createObjectURL(blob) };
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    /* One that can't be sent: its red edge, and the words at once (26 Dec 2026,
       the bug scan). The edge alone said nothing, and a phone shows no title. */
    function markBad(p) {
        if (p.bad) return;
        p.bad = true;
        p.tile.classList.add("is-bad");
        p.tile.title = "This one can't be sent";
        // One removed since, or found mid-send (the send says so itself).
        if (!sending && pictures.includes(p)) changed(badWords());
    }
    function badWords() {
        const bad = pictures.filter(p => p.bad);
        return !bad.length ? "" : bad.length > 1 ? `${bad.length} pictures can't be sent. Remove the ones with a red edge.`
            : `Picture ${pictures.indexOf(bad[0]) + 1} (${bad[0].file.name}) couldn't be read. Remove it.`;
    }

    let queue = Promise.resolve();
    function add(files) {
        const had = new Set(pictures.map(p => [p.file.name, p.file.size, p.file.lastModified].join("|")));
        const before = pictures.length;
        let wrong = 0, empty = 0, over = 0, again = 0;
        for (const file of files) {
            if (file.type ? !TYPES.includes(file.type) : !EXTENSION.test(file.name || "")) { wrong++; continue; }
            if (!file.size) { empty++; continue; }
            const key = [file.name, file.size, file.lastModified].join("|");
            if (had.has(key)) { again++; continue; }
            if (pictures.length >= max) { over++; continue; }
            // One at a time, in the order they were chosen.
            const small = queue = queue.catch(() => {}).then(() => makeSmall(file));
            const p = { file, small, tile: tileFor(file) };
            small.then(s => { p.tile.querySelector("img").src = s.url; }, () => markBad(p));
            // Not in that queue: known before Send can be pressed.
            checkKind(file).catch(() => markBad(p));
            pictures.push(p);
            had.add(key);
            grid.appendChild(p.tile);
        }
        // Nothing new taken: the one on its way is still the same.
        if (pictures.length > before) anew();
        paint();
        changed(over ? `You can send up to ${max} pictures, so ${over === 1 ? "the last one was" : `the last ${over} were`} left out.`
            : wrong ? "Pictures only: PNG or JPG. Anything else was left out."
            : empty ? "An empty file was left out."
            : again ? (again === 1 ? "That picture is already in." : `${again} of those pictures are already in.`) : "");
    }

    function tileFor(file) {
        const li = document.createElement("li");
        li.className = "ca-tile";
        const img = document.createElement("img");
        img.alt = "";
        const x = document.createElement("button");
        x.type = "button";
        x.className = "ca-remove";
        x.addEventListener("click", () => {
            if (sending) return;
            const at = pictures.findIndex(p => p.tile === li);
            if (at < 0) return;
            const [gone] = pictures.splice(at, 1);
            gone.small.then(s => URL.revokeObjectURL(s.url), () => {});
            li.remove();
            anew();
            paint();
            changed(badWords());
            const next = pictures[Math.min(at, pictures.length - 1)];
            (next ? next.tile.querySelector("button") : input).focus({ preventScroll: true });
        });
        li.append(img, x);
        return li;
    }

    function paint() {
        countEl.textContent = `${pictures.length} of ${max}`;
        const full = pictures.length >= max;
        addBtn.textContent = full ? "That's all you can send"
            : touch() ? (pictures.length ? "Tap to add more" : "Tap to add pictures")
            : pictures.length ? "Drop more or click" : "Drop pictures or click";
        input.disabled = closed || sending || full;
        /* Closed with a part-sent submission held (18 Dec 2026, the bug scan):
           any change would end it, and a new one couldn't be started. */
        const keep = closed && !!(draft || press);
        // Numbered as the refusals number them ("Picture 7 is too big").
        pictures.forEach((p, i) => {
            const x = p.tile.querySelector(".ca-remove");
            x.disabled = keep;
            x.setAttribute("aria-label", `Remove picture ${i + 1}${p.file.name ? `, ${p.file.name}` : ""}`);
        });
        grid.hidden = !pictures.length;
        counted();
    }

    input.addEventListener("change", () => {
        const files = Array.from(input.files || []);
        input.value = "";           // so the same file can be chosen again after Remove
        if (files.length && !sending) add(files);
    });

    function clear() {
        pictures.forEach(p => p.small.then(s => URL.revokeObjectURL(s.url), () => {}));
        pictures = [];
        grid.textContent = "";
        anew();
        paint();
    }

    // -------------------------------------------------------- sending them

    /* Its own fetch, not Api._timedFetch, which takes no signal: Cancel has to
       stop the pictures on their way (26 Dec 2026). Failures read the same. */
    async function post(body, signal) {
        const payload = JSON.stringify(body);
        const call = new AbortController();
        const stop = () => call.abort();
        let late = false;
        const timer = setTimeout(() => { late = true; stop(); }, Api.uploadTimeout(payload.length * AT_ONCE));     // they share the connection
        signal.addEventListener("abort", stop);
        let res, data;
        try {
            if (signal.aborted) throw cancelled();
            res = await fetch(FN, {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                credentials: "same-origin",
                body: payload,
                signal: call.signal
            });
            const text = await res.text();
            try { data = JSON.parse(text) || {}; } catch (e) { data = {}; }     // the platform's own error page
        } catch (e) {
            if (signal.aborted) throw cancelled();
            throw late ? Api._timeoutError() : new Error("That didn't send. Check your connection and try again.");
        } finally {
            clearTimeout(timer);
            signal.removeEventListener("abort", stop);
        }
        if (res.ok) return data;
        const err = new Error(data.error || "That didn't send. Try again in a minute.");
        err.status = res.status;
        err.data = data;
        throw err;
    }
    // Cancel pressed (js/console.js): no status, so what had gone is kept for Send again.
    const cancelled = () => Object.assign(new Error("Cancelled. Nothing was submitted."), { cancelled: true });
    // `work`, or Cancel the moment it is pressed: what `work` is waiting on can take seconds.
    const unless = (signal, work) => new Promise((ok, no) => {
        const stop = () => no(cancelled());
        if (signal.aborted) stop();
        signal.addEventListener("abort", stop);
        work.then(ok, no).finally(() => signal.removeEventListener("abort", stop));
    });
    // A dropped connection or a server's bad moment, asked again; a refusal is not.
    async function postAgain(body, signal, stopped) {
        for (let go = 1; ; go++) {
            try {
                return await post(body, signal);
            } catch (e) {
                if (e.cancelled) throw e;
                // The site-wide limit (_ratelimit.js) says when to ask again.
                if (e.status === 429 && e.data && e.data.reason === "rate-limit" && go < TRIES && !(stopped && stopped())) {
                    await wait(Math.min(60000, Number(e.data.retryInMs) || 5000) + Math.random() * 2000);
                    continue;
                }
                if ((e.status && e.status < 500) || go >= TRIES || (stopped && stopped())) throw e;
                await wait(go * 1500);
            }
        }
    }

    const asDataUrl = blob => new Promise((done, failed) => {
        const r = new FileReader();
        r.onload = () => done(r.result);
        r.onerror = () => failed(new Error("Couldn't read that file."));
        r.readAsDataURL(blob);
    });

    /* The screen stays on while pictures go up: a phone that locks itself
       stops sending. Let go by the browser when the tab is hidden, so asked
       for again when it is back. */
    let awake = null;
    async function stayAwake() {
        if (!sending || awake || document.hidden || !navigator.wakeLock) return;
        try {
            const lock = await navigator.wakeLock.request("screen");
            if (!sending) { lock.release().catch(() => {}); return; }
            awake = lock;
            lock.addEventListener("release", () => { if (awake === lock) awake = null; });
        } catch (e) { /* refused: the screen dims as usual */ }
    }
    document.addEventListener("visibilitychange", stayAwake);

    /* `read` is js/console.js's: a picture as a data: URL, shrunk if it is over
       4MB. `say` puts the progress on the Sending... screen. `signal` is its
       Cancel; `last` is called as the final step goes out, after which there
       may be an entry and Cancel is too late. */
    async function send({ habboName, website, read, say, signal, last }) {
        sending = true;
        paint();
        stayAwake();
        try {
            for (let round = 1; ; round++) {
                try {
                    return await unless(signal, sendOnce({ habboName, website, read, say, signal, last }));
                } catch (e) {
                    // Refused for good: there is nothing left to finish.
                    if (final(e)) anew();
                    // The draft has been swept away (a send left for hours): from the start, once.
                    if (!(e && e.data && e.data.restart) || round > 1) throw e;
                }
            }
        } finally {
            sending = false;
            if (awake) { awake.release().catch(() => {}); awake = null; }
            paint();
        }
    }

    /* Whether pressing Send again could never finish this draft (18 Dec 2026,
       the bug scan). Not so for a lost connection, a server's bad moment, a
       "try later", a session that ended, a nickname to change first, or
       pictures still missing. */
    function final(e) {
        const data = (e && e.data) || {};
        if (!e || !e.status || e.status >= 500 || e.status === 401 || e.status === 408) return false;
        if (e.status === 429) return data.eventFull === true || data.restart === true;
        return !data.nickRequired && !Array.isArray(data.missing);
    }

    const newRef = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");

    /* Cancelled, it can run on for a moment behind the form (a big picture
       being opened): from then it writes nothing the next send would use. */
    async function sendOnce({ habboName, website, read, say, signal, last }) {
        const goOn = () => { if (signal.aborted) throw cancelled(); };
        const all = pictures.slice();
        if (!draft || draft.name !== habboName) {
            draft = null;
            if (!press || press.name !== habboName || Date.now() - press.at >= DRAFT_MS) press = { name: habboName, ref: newRef(), at: Date.now() };
            const made = await postAgain({ op: "start", habboName, count: all.length, website, ref: press.ref }, signal);
            goOn();         // the press is kept, and its ref finds this again
            draft = { name: habboName, id: made.id, secret: made.secret, sent: new Set(), at: Date.now() };
            press = null;
        }
        const mine = draft;
        const tell = () => say(`Sending picture ${Math.min(all.length, mine.sent.size + 1)} of ${all.length}…`);
        tell();

        async function one(n, stopped) {
            const p = all[n - 1];
            let dataUrl, small = null;
            try {
                const made = await p.small;
                if (made.blob && made.blob.size <= SMALL_MAX) small = await asDataUrl(made.blob);
                goOn();
                dataUrl = await read(p.file);
            } catch (e) {
                goOn();
                markBad(p);
                throw new Error(`Picture ${n} (${p.file.name}) couldn't be read. Remove it and send again.`);
            }
            try {
                await postAgain({ op: "picture", id: mine.id, secret: mine.secret, n, dataUrl, small }, signal, stopped);
            } catch (e) {
                goOn();
                // This picture itself refused: which one it is, by name and by its red edge.
                if (e.status === 400 && e.data && e.data.n === n) {
                    markBad(p);
                    e.message = `${e.message.replace(`Picture ${n} `, `Picture ${n} (${p.file.name}) `)} Remove it and send again.`;
                }
                throw e;
            }
            mine.sent.add(n);
            mine.at = Date.now();
            goOn();
            tell();
        }
        async function sendAll(list) {
            let failed = null;
            const todo = list.filter(n => !mine.sent.has(n));
            const worker = async () => {
                while (todo.length && !failed) {
                    const n = todo.shift();
                    try { await one(n, () => !!failed); } catch (e) { failed = failed || e; }
                }
            };
            await Promise.all(Array.from({ length: AT_ONCE }, worker));
            if (failed) throw failed;
        }

        await sendAll(all.map((p, i) => i + 1));
        const finish = () => { goOn(); last(); return postAgain({ op: "finish", id: mine.id, secret: mine.secret }, signal); };
        let out;
        try {
            out = await finish();
        } catch (e) {
            if (!(e.data && Array.isArray(e.data.missing))) throw e;
            e.data.missing.forEach(n => mine.sent.delete(n));
            await sendAll(e.data.missing);
            out = await finish();
        }
        remember(out);
        return out;
    }

    // ---------------------------------------------------- finding them again

    /* This tab's own, so someone who isn't signed in and went elsewhere while
       it sent still finds the link here until the tab is closed. */
    function kept() {
        try { const k = JSON.parse(sessionStorage.getItem(KEPT) || "[]"); return Array.isArray(k) ? k.filter(a => a && typeof a.token === "string") : []; } catch (e) { return []; }
    }
    function remember(out) {
        const row = { token: out.token, count: out.count, event: out.event ? out.event.title : null, createdAt: new Date().toISOString() };
        try { sessionStorage.setItem(KEPT, JSON.stringify([row].concat(kept()).slice(0, 10))); } catch (e) { /* the thanks page has it */ }
    }

    async function copy(text, field) {
        try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* refused, or an old browser */ }
        try { field.focus(); field.select(); return document.execCommand("copy"); } catch (e) { return false; }
    }

    // A link in a box, with Copy Link and Open.
    function linkBox(token) {
        const el = document.createElement("div");
        el.className = "ca-link";
        const field = document.createElement("input");
        field.type = "text";
        field.readOnly = true;
        field.className = "console-input console-input-line";
        field.value = linkOf(token);
        field.setAttribute("aria-label", "Your submission's link");
        field.addEventListener("focus", () => field.select());
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "console-btn";
        copyBtn.textContent = "Copy link";
        let back = 0;
        copyBtn.addEventListener("click", async () => {
            const said = await copy(field.value, field) ? "Copied" : touch() ? "Hold the link to copy it" : "Press Ctrl+C";
            copyBtn.textContent = said;
            // The long one fits its line only without the button's side padding.
            copyBtn.style.padding = said.length > 12 ? "0 3px" : "";
            clearTimeout(back);
            back = setTimeout(() => { copyBtn.textContent = "Copy link"; copyBtn.style.padding = ""; }, 2000);
        });
        const open = document.createElement("a");
        open.className = "console-btn";
        open.href = field.value;
        open.target = "_blank";
        open.rel = "noopener";
        open.textContent = "Open";
        const row = document.createElement("div");
        row.className = "ca-link-btns";
        row.append(copyBtn, open);
        el.append(field, row);
        return el;
    }

    const day = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""; };

    let asked = 0;
    async function paintMine() {
        const mine = ++asked;
        let albums = [];
        if (window.Account && Account.current) {
            try {
                const res = await Api._timedFetch(FN + "?mine=1", { headers: { Accept: "application/json" }, credentials: "same-origin", cache: "no-store" }, 15000);
                const data = await Api._body(res, {});
                if (res.ok && Array.isArray(data.albums)) albums = data.albums;
            } catch (e) { /* only this tab's, then */ }
        }
        if (mine !== asked) return;
        albums = albums.concat(kept().filter(k => !albums.some(a => a.token === k.token)));
        mineBox.hidden = !albums.length;
        const list = mineBox.querySelector("ul");
        list.textContent = "";
        albums.forEach(a => {
            const li = document.createElement("li");
            const name = document.createElement("p");
            name.className = "ca-mine-name";
            name.textContent = a.event || "Your submission";
            const what = document.createElement("p");
            what.className = "console-note ca-mine-what";
            what.textContent = `${plural(a.count)}, sent ${day(a.sentAt || a.createdAt)}.${a.deletesAt ? ` Kept until ${day(a.deletesAt)}.` : ""}`;
            li.append(name, what, linkBox(a.token));
            list.appendChild(li);
        });
    }

    window.EntryAlbum = {
        // How many pictures the event takes; 0 puts the ordinary form back.
        take(n) {
            max = n;
            box.hidden = !n;
            /* Lowered in the Warren while they were choosing: theirs are kept,
               and problem() says how many to take out (22 Dec 2026). */
            if (!max) clear();
            paint();
        },
        lock(shut) { closed = shut; paint(); },
        onChange(fn) { changed = fn; },
        // Told whenever the pictures picked may have changed (the leave warning, js/console.js).
        onCount(fn) { counted = fn; },
        // What's wrong with it as it stands, in words, or "".
        problem() {
            if (!pictures.length) return "Choose some pictures of your entry.";
            // One already on its way is still taken, however many it has.
            const over = draft || press ? 0 : pictures.length - max;
            if (over > 0) return `You can send up to ${max} pictures. Remove ${over} and send again.`;
            const bad = pictures.findIndex(p => p.bad);
            return bad < 0 ? "" : `Picture ${bad + 1} (${pictures[bad].file.name}) couldn't be read. Remove it and send again.`;
        },
        clear, send, unless, linkBox, paintMine,
        /* Whether Send again would carry on with a submission already started
           under this name (18 Dec 2026, the bug scan): the server takes the
           rest of it even once the event has closed. */
        held(name) { const on = draft || press; return !!on && on.name === name && Date.now() - on.at < DRAFT_MS; },
        // Whether the server has begun it: it is then its account's, signed out since or not.
        begun() { return !!draft; },
        // How many are picked (the Sign in and leave warnings, js/console.js).
        count() { return pictures.length; },
        /* A single-picture entry's little copy (16 Dec 2026, the bug scan),
           made just as an album picture's is, as a data: URL; null when it
           comes out over SMALL_MAX. Throws on a picture that can't be read. */
        async smallOf(file) {
            const made = await makeSmall(file);
            URL.revokeObjectURL(made.url);
            return made.blob && made.blob.size <= SMALL_MAX ? asDataUrl(made.blob) : null;
        }
    };
    paint();
})();
