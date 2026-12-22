/* The Warren's Controls for the Christmas messages and the Year in Review
   (warren.html, #festive-card and #review-card; 19 Dec 2026, the owner's:
   "Build full controls for christmas and year review messages into the warren,
   alongside the controls for the year in review").

   Two cards over one setting, `festive` (js/festive.js has the words it starts
   from; netlify/functions/settings.js keeps the changes): the Christmas
   messages with how every pop-up shows, and the Year in Review's own pop-up
   and its show. Nothing is live until that card's Save, and each Save sends
   its own card's part only, so an edit left in the other is not put live with
   it. Preview opens the homepage in a new tab with the draft, for this browser
   alone (DRAFT_KEY; js/skin-wear.js and js/xmas-popup.js).

   The menu row's Shown, Admins only or Hidden is the Homepage menu card's, and
   is saved at once (AdminMenu.setSeen in js/admin-menu.js). */
(function () {
    "use strict";
    const Festive = window.Festive;
    const DRAFT_KEY = "mazerats_festive_draft";
    const PICTURE = "/assets/img/xmas-popup.png?v=1", REVIEW_PICTURE = "/assets/img/review-popup.webp?v=1";      // as js/xmas-popup.js
    const NAMES = { soon: "Before Christmas", eve: "Christmas Eve", day: "Christmas Day", box: "Boxing Day", review: "Year in Review" };
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const copy = (x) => JSON.parse(JSON.stringify(x));
    // Each card's part of the setting: the Christmas card has everything that is not the review's.
    const PART = {
        xmas: (F) => { const c = copy(F); delete c.show; delete c.messages.review; return c; },
        review: (F) => ({ show: copy(F.show), messages: { review: copy(F.messages.review) } })
    };
    const OTHER = { xmas: "review", review: "xmas" };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const join = (a, b) => Object.assign({}, a, b, { messages: Object.assign({}, a.messages, b.messages) });

    const $ = (id) => document.getElementById(id);
    function canWrite() {
        let r = "";
        try { r = typeof window.AdminRole === "function" ? String(window.AdminRole() || "") : ""; } catch (e) { r = ""; }
        return r ? r === "owner" || r === "admin" : !document.body.classList.contains("is-viewer");
    }
    const token = () => { let t = ""; try { t = typeof window.AdminToken === "function" ? window.AdminToken() : ""; } catch (e) { /* none */ } return t; };

    let saved = Festive.merge(null), savedAt = "", draft = Festive.merge(null), loaded = false, saving = false;
    let tab = "eve";                    // the Christmas message being edited
    const changed = (card) => loaded && !same(PART[card](draft), PART[card](saved));
    const locked = () => !loaded || !canWrite();

    function el(tagName, props, ...kids) {
        const e = document.createElement(tagName);
        for (const [k, v] of Object.entries(props || {})) {
            if (k === "class") e.className = v; else if (k === "text") e.textContent = v;
            else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
            else e[k] = v;
        }
        e.append(...kids.filter((x) => x != null));
        return e;
    }
    function say(card, text, bad) {
        const s = $(card === "xmas" ? "festive-status" : "review-status");
        s.textContent = text; s.classList.toggle("is-bad", !!bad); s.style.display = text ? "block" : "none";
    }

    // ---------- the fields ----------
    let uid = 0;
    function row(name, hint, ...controls) {
        const id = "fe-" + (++uid), first = controls[0], box = /^(INPUT|TEXTAREA)$/.test(first.tagName);
        const label = el(box ? "label" : "span", { class: "fe-name", text: name });
        if (box) { first.id = id; label.htmlFor = id; } else { label.id = id; first.setAttribute("aria-labelledby", id); }
        return el("div", { class: "fe-row" }, label, el("div", { class: "fe-field" }, ...controls, hint ? el("p", { class: "admin-hint fe-hint", text: hint }) : null));
    }
    function seg(at, key, options, card, after) {
        const box = el("div", { class: "ctl-seg" });
        box.setAttribute("role", "group");
        const light = () => [...box.children].forEach((b) => { const on = b.dataset.v === String(at[key]); b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); });
        options.forEach(([value, name]) => {
            const b = el("button", { type: "button", class: "btn-enter-mini", text: name, disabled: locked(), onclick: () => { at[key] = value; light(); touched(card); if (after) after(); } });
            b.dataset.v = String(value);
            box.append(b);
        });
        light();
        return box;
    }
    const onOff = (at, key, card, after) => seg(at, key, [[true, "On"], [false, "Off"]], card, after);
    function words(at, key, card, long) {
        const most = Festive.MOST[key], left = el("span", { class: "fe-left" });
        const count = () => { const n = Array.from(box.value).length; left.textContent = `${n} / ${most}`; left.classList.toggle("is-bad", n > most); };
        const box = el(long ? "textarea" : "input", { class: "ctl-input" + (long ? " ctl-textarea" : ""), readOnly: locked(), oninput: () => { at[key] = box.value; count(); touched(card); } });
        if (long) box.rows = key === "lines" ? 5 : 10; else box.type = "text";
        box.value = at[key];
        count();
        return [box, left];
    }
    function number(at, key, card, min, max, step, unit) {
        const said = el("span", { class: "fe-left" }), read = () => { said.textContent = at[key] + unit; };
        const box = el("input", { type: "range", min, max, step, disabled: locked(), oninput: () => { at[key] = Number(box.value); read(); touched(card); } });
        box.value = at[key];
        read();
        return [box, said];
    }
    const daysIn = (m) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    function date(at, key, card, label) {
        const [m, d] = at[key].split("-").map(Number), two = (n) => String(n).padStart(2, "0");
        const day = el("select", { class: "ctl-input", disabled: locked() }), month = el("select", { class: "ctl-input", disabled: locked() });
        day.setAttribute("aria-label", label + ", day"); month.setAttribute("aria-label", label + ", month");
        MONTHS.forEach((n, i) => month.append(el("option", { value: i + 1, text: n })));
        const fill = (mm, dd) => { day.replaceChildren(...Array.from({ length: daysIn(mm) }, (x, i) => el("option", { value: i + 1, text: i + 1 }))); day.value = Math.min(dd, daysIn(mm)); };
        month.value = m; fill(m, d);
        const set = () => { fill(+month.value, +day.value); at[key] = two(+month.value) + "-" + two(+day.value); touched(card); };
        day.addEventListener("change", set); month.addEventListener("change", set);
        return el("span", { class: "fe-date" }, day, month);
    }
    // The Year in Review's year: this one and the next few, and whichever is set.
    function yearBox(m, card) {
        const pick = el("select", { class: "ctl-input", disabled: locked() }), now = new Date().getFullYear();
        pick.setAttribute("aria-label", "The year it opens by itself");
        for (const y of [...new Set([2026, m.year, now, now + 1, now + 2])].filter((y) => y >= 2026).sort((a, b) => a - b)) pick.append(el("option", { value: y, text: y }));
        pick.value = m.year;
        pick.addEventListener("change", () => { m.year = Number(pick.value); touched(card); });
        return pick;
    }
    const sayDay = (s) => `${+s.slice(3)} ${MONTHS[s.slice(0, 2) - 1]}`;
    const sayDays = (m) => (m.from === m.to ? sayDay(m.from) : `${sayDay(m.from)} to ${sayDay(m.to)}`);
    function picture(m, kind, card) {
        const img = el("img", { class: "fe-pic", alt: "" }), note = el("span", { class: "fe-left" });
        const file = el("input", { type: "file", accept: "image/png,image/jpeg,image/gif,image/webp", hidden: true });
        const pick = el("button", { type: "button", class: "ctl-btn", text: "Upload another", onclick: () => file.click() });
        const usual = el("button", { type: "button", class: "ctl-btn", text: "Use the usual picture", onclick: () => { m.picture = ""; show(); touched(card); } });
        const show = () => { img.src = m.picture || (kind === "review" ? REVIEW_PICTURE : PICTURE); usual.hidden = !m.picture; pick.disabled = usual.disabled = locked(); };
        file.addEventListener("change", async () => {
            const f = file.files[0];
            if (!f) return;
            pick.disabled = true; note.textContent = "Uploading…";
            try {
                const r = await window.AdminUpload("popup-" + kind, f);
                /* Saved or discarded meanwhile: the draft is a new one, and so is the form (19 Dec 2026, the bug scan). */
                const now = draft.messages[kind];
                /* Or the form was drawn again over it (On/Off, a message tab): the same draft, but this one is off the page (20 Dec 2026, the bug scan). */
                if (now !== m || !img.isConnected) { now.picture = r.url; paint(card); touched(card); say(card, r.notice || "Picture uploaded. Save to put it live."); return; }
                m.picture = r.url; note.textContent = r.notice || "Uploaded. Save to put it live.";
                touched(card);
            } catch (e) {
                note.textContent = (e && e.message) || "Upload failed.";
                if (e && e.status === 401 && window.AdminLockOut) window.AdminLockOut();
            }
            file.value = ""; show();
        });
        show();
        return el("div", { class: "fe-pics" }, img, el("div", { class: "fe-row-of" }, pick, usual, file, note));
    }
    // Every field of one message, the same for all five.
    function messageForm(kind, card, after) {
        const m = draft.messages[kind], review = kind === "review";
        const back = el("button", { type: "button", class: "ctl-btn", text: "Original words", title: "Puts this message back as it was written", disabled: locked(), onclick: () => {
            for (const k of ["title", "head", "text", "sign", "button"]) m[k] = Festive.DEFAULTS.messages[kind][k];
            paint(card); touched(card);
        } });
        return el("div", { class: "fe-form" },
            row(review ? "Opens by itself" : "This message", review ? "On, it opens for visitors on these dates, menu row or not. If there's a Christmas message that day too, that comes first and this follows once it's closed." : "", onOff(m, "on", card, after)),
            review ? row("How often", "For each visitor. Watching the show counts as having seen it.", seg(m, "again", [["once", "Once"], ["daily", "Once a day"], ["always", "Every page load"]], card)) : null,
            review ? row("Year", "It opens by itself in this year only. The show itself is 2026's, so change this once the next one is built.", yearBox(m, card)) : null,
            row("Dates", (review ? "In that year" : "Every year") + ", both days included, by each visitor's own calendar.", el("div", { class: "fe-row-of" }, date(m, "from", card, "From"), el("span", { class: "fe-to", text: "to" }), date(m, "to", card, "To"))),
            row("Window title", "", ...words(m, "title", card)),
            row("Headline", "", ...words(m, "head", card)),
            row("Message", "Leave an empty line between paragraphs. One long block is split into short ones for you.", ...words(m, "text", card, true)),
            row("Sign-off", "Leave it empty for none.", ...words(m, "sign", card)),
            row("Button says", "", ...words(m, "button", card)),
            review ? null : row("Button does", "", seg(m, "does", [["fireworks", "Fireworks"], ["close", "Just closes"]], card)),
            row("Picture", "Shown at 430 by 248, so 1290 by 744 is ideal. The lights hang over its top edge.", picture(m, kind, card)),
            el("div", { class: "fe-row-of" }, el("button", { type: "button", class: "ctl-btn", text: "Preview", title: "Opens the homepage in a new tab with this message, saved or not. Only you see it.", onclick: () => preview(kind, card) }), back));
    }

    // ---------- the two cards ----------
    const title = (text, sub) => el("h4", { class: "fe-title", text }, sub ? el("span", { class: "sk-sub", text: sub }) : null);
    function paintXmas() {
        const tabs = el("div", { class: "ctl-seg fe-tabs" });
        tabs.setAttribute("role", "group"); tabs.setAttribute("aria-label", "Which message");
        Festive.XMAS.forEach((k) => {
            const b = el("button", { type: "button", class: "btn-enter-mini" + (k === tab ? " active" : ""), text: NAMES[k] + (draft.messages[k].on ? "" : " (off)"), onclick: () => { tab = k; paintXmas(); const now = $("festive-body").querySelector(".fe-tabs .active"); if (now) now.focus(); } });
            b.setAttribute("aria-pressed", String(k === tab));
            tabs.append(b);
        });
        const asked = draft.round !== saved.round;
        $("festive-body").replaceChildren(
            el("div", { class: "fe-form" }, row("All of them", "Off, none of the four opens, whatever each one says.", onOff(draft, "on", "xmas"))),
            title("The messages"), tabs, messageForm(tab, "xmas", paintXmas),
            title("How pop-ups show", "the Year in Review's too"),
            el("div", { class: "fe-form" },
                row("Where", "", seg(draft, "pages", [["both", "Both"], ["home", "Homepage"], ["landing", "Landing page"]], "xmas")),
                row("How often", "Each Christmas message, for each visitor. The Year in Review has its own, below.", seg(draft, "again", [["once", "Once"], ["daily", "Once a day"], ["always", "Every page load"]], "xmas")),
                row("Opens after", "", ...number(draft, "wait", "xmas", 1, 60, 1, "s")),
                row("Festoon lights", "", onOff(draft, "lights", "xmas")),
                row("Show again", "For when the words change after people have seen them. It happens when you save.", el("button", { type: "button", class: "ctl-btn", text: asked ? "Will show again once saved" : "Show again to everyone", disabled: locked() || asked, onclick: () => { draft.round = Math.min(9999, saved.round + 1); paintXmas(); touched("xmas"); } }))));
    }
    function paintRow() {
        const now = window.AdminMenu && AdminMenu.seenNow ? AdminMenu.seenNow("review") : "";
        document.querySelectorAll("#review-row-seg button").forEach((b) => {
            b.classList.toggle("active", b.dataset.seen === now); b.setAttribute("aria-pressed", String(b.dataset.seen === now));
            b.disabled = !now || !canWrite();
        });
        summaries();
    }
    function paintReview() {
        const S = draft.show;
        const parts = el("div", { class: "fe-parts" }, ...Festive.PARTS.map((p) => {
            const tick = el("input", { type: "checkbox", checked: !S.hide.includes(p.id), disabled: locked(), onchange: () => {
                // In the list's own order, so a tick taken out and put back is no change.
                const out = new Set(S.hide); if (tick.checked) out.delete(p.id); else out.add(p.id);
                if (Festive.PARTS.length - out.size < Festive.FEWEST) { tick.checked = true; say("review", `The show needs at least ${Festive.FEWEST} of its parts.`, true); return; }
                S.hide = Festive.PARTS.map((x) => x.id).filter((id) => out.has(id)); touched("review");
            } });
            return el("label", { class: "fe-part" }, tick, el("span", { text: p.name }), el("span", { class: "fe-when", text: p.when }));
        }));
        parts.setAttribute("role", "group");
        $("review-body").replaceChildren(
            title("Its pop-up", "also what mazerats.net/review2026 opens"),
            messageForm("review", "review"),
            title("The show"),
            el("div", { class: "fe-form" },
                row("Before it starts", "One line each, six at most: they fade in and out in turn over the maze background. Leave it empty for none.", ...words(S, "lines", "review", true)),
                row("Countdown", "Five to one in coloured lights, with its own sound.", onOff(S, "countdown", "review")),
                row("Stays at the end", "How long the night sky and the Watch Again button stay up. At 0 it closes straight away.", ...number(S, "stay", "review", 0, 60, 5, "s")),
                row("Music starts at", "Visitors can still change it.", ...number(S, "volume", "review", 5, 100, 5, "%")),
                row("Firework sounds", "", onOff(S, "booms", "review")),
                row("Ghostly voices", "Over Liminal Labyrinth and Quackface.", onOff(S, "voices", "review")),
                row("Searchlights", "", onOff(S, "beams", "review")),
                row("Events and mazes count", "", onOff(S, "counts", "review")),
                row("Opening title", "", ...words(S, "opening", "review")),
                row("Line under it", "Leave it empty for none.", ...words(S, "openingLine", "review")),
                row("Last words", "", ...words(S, "farewell", "review")),
                row("Line under them", "Leave it empty for none.", ...words(S, "farewellLine", "review")),
                row("In the show", "Untick to leave one out; the rest are shown a little longer.", parts),
                el("div", { class: "fe-row-of" }, el("button", { type: "button", class: "ctl-btn", text: "Original show", title: "Puts everything under The show back as it was built", disabled: locked(), onclick: () => { draft.show = copy(Festive.DEFAULTS.show); paintReview(); touched("review"); } }))));
        paintRow();
    }
    /* Drawn again with the focus where it was (20 Dec 2026, the bug scan): a
       save, On/Off or Original words rebuilt the card under the field being
       typed in, and the next keys went nowhere. The same place in the same card. */
    function keepFocus(fn) {
        const a = document.activeElement, box = a && a.closest ? a.closest("#festive-body, #review-body") : null;
        if (!box) return fn();
        const all = () => [...box.querySelectorAll("input, textarea, select, button")];
        const i = all().indexOf(a), sel = typeof a.selectionStart === "number" ? [a.selectionStart, a.selectionEnd] : null;
        fn();
        const b = all()[i];
        if (!b || b === document.activeElement || b.disabled) return;
        b.focus({ preventScroll: true });
        if (sel && b.tagName === a.tagName && typeof b.setSelectionRange === "function") try { b.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text box */ }
    }
    const paint = (card) => keepFocus(() => (card === "xmas" ? paintXmas() : paintReview()));

    // What visitors have now, in a line, for the folded bar (js/admin-ctl-folds.js).
    function summaries() {
        if (!loaded) return;
        const on = Festive.XMAS.filter((k) => Festive.isOn(saved, k)), today = Festive.queue(saved, new Date()), m = saved.messages.review;
        $("festive-now").textContent = !saved.on ? "Off" : !on.length ? "All four are off"
            : (today.length ? `Showing today: ${today.map((k) => NAMES[k]).join(", then ")} · ` : "") + on.map((k) => `${NAMES[k]} ${sayDays(saved.messages[k])}`).join(", ");
        const how = window.AdminMenu && AdminMenu.seenNow ? AdminMenu.seenNow("review") : "";
        $("review-now").textContent = (how ? `Menu row: ${{ shown: "Shown", admins: "Admins only", hidden: "Hidden" }[how]} · ` : "") + (m.on ? `Opens by itself ${sayDays(m)} ${m.year}` : "Doesn't open by itself");
    }
    function bars() {
        for (const card of ["xmas", "review"]) {
            const id = card === "xmas" ? "festive" : "review", dirty = changed(card);
            $(id + "-save").disabled = !dirty || saving || !canWrite();
            $(id + "-discard").disabled = !dirty || saving;
        }
        summaries();
    }
    function touched(card) { say(card, ""); bars(); }

    function preview(kind, card) {
        const whole = Festive.clean(draft);
        if (typeof whole === "string") { say(card, whole, true); return; }
        try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), festive: Festive.changes(whole) })); }
        catch (e) { say(card, "This browser won't keep the preview.", true); return; }
        window.open("/home?popup-preview=" + kind, "_blank", "noopener");
    }

    // ---------- reading and saving ----------
    const readFrom = (s) => { saved = Festive.merge(s && s.festive); savedAt = s && typeof s.festiveAt === "string" ? s.festiveAt : ""; };
    const paintAll = () => keepFocus(() => { paintXmas(); paintReview(); bars(); });
    async function load() {
        try {
            readFrom(await window.AdminFreshSettings(30000));
            draft = copy(saved); loaded = true;
        } catch (e) {
            for (const card of ["xmas", "review"]) say(card, "Couldn't read the settings. Reload to try again.", true);
            // On the folded bars too, which said "Reading the settings…" for good (20 Dec 2026, the bug scan).
            for (const id of ["festive-now", "review-now"]) if ($(id)) $(id).textContent = "Couldn't read the settings. Reload to try again.";
        }
        paintAll();
    }
    async function save(card) {
        if (saving || !changed(card)) return;
        const t = token();
        if (!t) { say(card, "Sign in first.", true); return; }
        // This card's part of the draft, over what is stored.
        const whole = Festive.clean(join(saved, PART[card](draft)));
        if (typeof whole === "string") { say(card, whole, true); return; }
        const sent = PART[card](draft);
        saving = true; bars(); say(card, "Saving…");
        try {
            const s = await Api.updateSiteSettings(t, { festive: whole, festiveBase: savedAt });
            if (!s || !("festive" in s)) throw new Error("The site's answer made no sense, so this may not have saved. Reload the page to check.");
            // Anything typed meanwhile, here or in the other card, is still there and still unsaved.
            const later = same(PART[card](draft), sent) ? null : PART[card](draft), other = changed(OTHER[card]) ? PART[OTHER[card]](draft) : null;
            readFrom(s);
            draft = copy(saved);
            if (other) draft = join(draft, other);
            if (later) draft = join(draft, later);
            saving = false;
            /* Both cards again: their fields edit the draft they were drawn
               from, and this is a new one. */
            paintAll();
            say(card, later ? "Saved, but not what you typed since: press Save again for that." : "Saved. Visitors have it on their next page load.");
        } catch (e) {
            saving = false;
            if (e && e.status === 409 && e.data && typeof e.data === "object") {
                // What the other card had of its own; with nothing, it takes theirs either way (19 Dec 2026, the bug scan).
                const mine = PART[card](draft), others = changed(OTHER[card]) ? PART[OTHER[card]](draft) : null;
                readFrom(e.data);
                draft = join(join(copy(saved), mine), others || {});
                paintAll();
                const ask = window.AdminConfirm ? await window.AdminConfirm("Someone else (or you, in another tab) has saved these since you opened this page, so yours was not saved.<br><br>Load theirs instead? Your changes here will be thrown away. Press No to keep yours; Save then puts them live over theirs.") : false;
                if (ask) { draft = join(draft, PART[card](saved)); paintAll(); say(card, "Theirs is loaded. This is what visitors have now."); }
                else say(card, "Not saved: someone else changed these first. Press Save again to put yours live, or Discard to take theirs.", true);
            } else if (e && e.status === 401) {
                say(card, "Not saved: your session had expired. Sign in, then try again.", true);
                if (window.AdminLockOut) window.AdminLockOut();
            } else say(card, (e && e.message) || "Couldn't save that. Try again.", true);
        }
        bars();
    }
    function discard(card) { draft = join(draft, PART[card](saved)); paintAll(); say(card, ""); }

    // For js/admin.js: edits not saved, for the log out and leave-page questions.
    window.AdminFestive = {
        isDirty: () => changed("xmas") || changed("review"),
        reset() { if (!loaded) return; draft = copy(saved); say("xmas", ""); say("review", ""); paintAll(); }
    };

    document.addEventListener("DOMContentLoaded", () => {
        const card = $("festive-card");
        if (!card) return;
        paintAll();
        $("festive-save").addEventListener("click", () => save("xmas"));
        $("festive-discard").addEventListener("click", () => discard("xmas"));
        $("review-save").addEventListener("click", () => save("review"));
        $("review-discard").addEventListener("click", () => discard("review"));
        $("review-row-seg").addEventListener("click", async (e) => {
            const b = e.target.closest("[data-seen]");
            if (!b || b.disabled || b.classList.contains("active")) return;
            say("review", "Saving…");
            const wrong = await AdminMenu.setSeen("review", b.dataset.seen);
            say("review", wrong || { shown: "Live: Year in Review is in everyone's menu.", admins: "Only signed-in admins see the menu row now.", hidden: "The menu row is hidden from everyone." }[b.dataset.seen], !!wrong);
            paintRow();
        });
        document.addEventListener("admin:menu-painted", paintRow);
        let viewer = document.body.classList.contains("is-viewer");
        new MutationObserver(() => {
            const now = document.body.classList.contains("is-viewer");
            if (now !== viewer) { viewer = now; paintAll(); }
        }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
        // Read when the Controls are first shown, as the menu card is.
        const panel = card.closest(".admin-panel");
        if (!panel || !panel.hidden) load();
        else {
            const watch = new MutationObserver(() => { if (!panel.hidden) { watch.disconnect(); load(); } });
            watch.observe(panel, { attributes: true, attributeFilter: ["hidden"] });
        }
    });
})();
