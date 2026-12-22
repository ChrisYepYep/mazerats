/* /ecshop: pick furni and quantities, copy the productcode,quantity list for an
   EC furni request (17 Dec 2026, the owner's).

   Staff's form takes PRODUCT codes (21 Dec 2026): "a2 heart", not heart. Each
   furni has its code in pc, or in pm the few it could be, or neither (see
   netlify/functions/_ecshop-codes.js); pe marks one put in by hand (ADDING AND
   AMENDING CODES, below). Only a known code goes in the copied
   list; the rest stay on the list being built and are named under it. The list
   itself is still kept by class name, so lists saved before this still work.

   The list is /.netlify/functions/ecshop-data (see netlify/functions/_ecshop.js):
   every furni Habbo Origins' own texts name, by class name, with FurniIndex's
   pictures and dates where it has them. The page asks again every ten minutes
   and when the tab comes back into view; a new copy is swapped in without
   losing the list being built, and anything on it that Origins no longer
   names is marked. The list lives in this browser (localStorage) only. */
(function () {
    "use strict";

    const DATA = "/.netlify/functions/ecshop-data";
    const POPULAR = "/.netlify/functions/ecshop-popular";
    const SENT_KEY = "mazerats_ecshop_sent";
    // The opening view becomes Popular once this many lists have been copied (one a person a day counts), with at least MIN_POPULAR furni on them.
    const POPULAR_AFTER = 5;
    const RECENT_MS = 7 * 24 * 60 * 60 * 1000;   // Recently Added: the last 7 days
    const MIN_POPULAR = 3;
    const CART_KEY = "mazerats_ecshop_cart";
    const POLL_MS = 10 * 60 * 1000;
    const PAGE = 60;
    const MAX_QTY = 100000;

    const $ = id => document.getElementById(id);
    const els = {
        status: $("ec-status"), q: $("ec-q"), chips: $("ec-status-chips"), kind: $("ec-kind"),
        sort: $("ec-sort"), count: $("ec-count"), list: $("ec-list"), more: $("ec-more"),
        cartStats: $("ec-cart-stats"), cartList: $("ec-cart-list"), csv: $("ec-csv"), nocode: $("ec-nocode"), copy: $("ec-copy"), save: $("ec-save"),
        clear: $("ec-clear"), pasteOpen: $("ec-paste-open"), paste: $("ec-paste"), pasteText: $("ec-paste-text"),
        pasteAdd: $("ec-paste-add"), pasteReplace: $("ec-paste-replace"), pasteCancel: $("ec-paste-cancel"),
        pasteReport: $("ec-paste-report"), changes: $("ec-changes"), changesBody: $("ec-changes-body"), toast: $("ec-toast")
    };

    const STATUS = {
        popular: { label: "Popular", title: "The furni most often on copied lists" },
        all: { label: "All" },
        r: { label: "Released", title: "On FurniIndex, with a release date" },
        new: { label: "Recently Added", title: "Added to Habbo Origins in the last 7 days" },
        u: { label: "Not on FurniIndex", title: "Named by Origins but not on FurniIndex (yet) — may be unreleased" },
        t: { label: "Test / placeholder", title: "Origins has no proper name for it: likely staff, test or ad furni" }
    };

    const state = {
        data: null, byClass: new Map(), byLower: new Map(),
        filter: "all", filterChosen: false, shown: PAGE, results: [],
        sort: "",              // the sort picked from the menu, "" until one is
        popular: null,         // Map class -> { lists, qty, rank } once there are enough lists
        cart: loadCart()       // [{ c, q }] in the order added
    };

    /* ---------- helpers ---------- */
    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    const fmtDate = iso => {
        const d = new Date(iso.length <= 10 ? iso + "T00:00:00Z" : iso);
        return isNaN(d) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    };
    const fmtWhen = ms => new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const nameOf = it => it.n || it.c;
    /* When a furni was added: the later of its first FurniIndex release date
       and when this list first saw it in Origins' texts (not counting the
       furni already there when the list started keeping track). */
    const addedAt = it => {
        if (it._a !== undefined) return it._a;
        let t = 0;
        it._ad = false;     // true when the time is only a date (a release date)
        if (state.data && it.fs > state.data.trackingSince) t = it.fs;
        if (it.rd && it.rd.length) { const r = Date.parse(it.rd[0] + "T00:00:00Z"); if (r > t) { t = r; it._ad = true; } }
        return (it._a = t);
    };
    const isNew = it => { const t = addedAt(it); return !!t && Date.now() - t < RECENT_MS; };
    const clampQty = n => Math.max(0, Math.min(MAX_QTY, Math.floor(Number(n) || 0)));

    function loadCart() {
        try {
            const v = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
            return Array.isArray(v) ? v.filter(x => x && typeof x.c === "string" && x.q > 0).map(x => ({ c: x.c, q: clampQty(x.q) })) : [];
        } catch (e) { return []; }
    }
    function saveCart() {
        try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (e) { /* private mode: the list lives as long as the tab */ }
    }
    /* Redraws and the keyboard (18 Dec 2026, the bug scan). put() rewrites a
       box's HTML and, if the control in use was inside, gives the focus to its
       new copy. whenFree() holds a redraw nobody asked for (an update, another
       tab) while a quantity box is in use, and does it once the box is left;
       the short wait lets the press that left the box land first. */
    const focusKey = a => {
        const row = a.closest("[data-c]");
        let sel = a.tagName.toLowerCase() + (a.classList.length ? "." + CSS.escape(a.classList[0]) : "");
        for (const k of a.getAttributeNames()) if (k.startsWith("data-")) sel += `[${k}="${CSS.escape(a.getAttribute(k))}"]`;
        return (row && row !== a ? `[data-c="${CSS.escape(row.dataset.c)}"] ` : "") + sel;
    };
    function put(el, html) {
        const a = document.activeElement;
        const key = a && a !== el && el.contains(a) ? focusKey(a) : "";
        el.innerHTML = html;
        const again = key && el.querySelector(key);
        if (again) again.focus({ preventScroll: true });
    }
    const held = new Map();
    const inQtyBox = () => !!document.activeElement && document.activeElement.classList.contains("ec-qty-in");
    function whenFree(key, draw) {
        if (inQtyBox()) held.set(key, draw);
        else draw();
    }
    function drawHeld() {
        if (inQtyBox()) return;
        const draws = [...held.values()];
        held.clear();
        draws.forEach(draw => draw());
    }
    document.addEventListener("focusout", () => { if (held.size) setTimeout(drawHeld, 400); });

    // The browser's own words for a dropped connection or a cut-off answer ("Failed to fetch") are nobody's.
    const sayError = e => (e instanceof TypeError || e instanceof SyntaxError) ? "Couldn't load the furni list." : e.message;

    let toastTimer = 0;
    function toast(msg) {
        els.toast.textContent = msg;
        els.toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { els.toast.hidden = true; }, 4000);
    }

    /* ---------- data ---------- */
    function useData(data) {
        state.data = data;
        state.byClass = new Map(data.items.map(it => [it.c, it]));
        state.byLower = new Map(data.items.map(it => [it.c.toLowerCase(), it]));
        state.byCode = new Map(data.items.filter(it => it.pc).map(it => [it.pc, it]));
        state.byCodeLower = new Map(data.items.filter(it => it.pc).map(it => [it.pc.toLowerCase(), it]));
        renderStatus();
        renderAdded();
        renderChanges();
        renderChips();
        applyFilters(false);
        renderCart();
        // The open viewer follows too, so it never shows or copies an old code (22 Dec 2026).
        const open = viewer.it && state.byClass.get(viewer.it.c);
        if (open) { viewer.it = open; showCode(open); }
    }

    /* onBytes(received) is called as the body arrives, when given: the
       first load's loading bar. Anything else reads it whole. */
    async function fetchData(since, onBytes) {
        const url = since ? `${DATA}?v=${encodeURIComponent(since)}` : DATA;
        const res = await fetch(url, { cache: "no-cache" });
        if (res.status === 204) return null;
        if (!res.ok) {
            let msg = "Couldn't load the furni list.";
            try { msg = (await res.json()).error || msg; } catch (e) { /* not JSON */ }
            throw new Error(msg);
        }
        if (!onBytes || !res.body || !res.body.getReader) return res.json();
        const reader = res.body.getReader();
        const parts = [];
        let got = 0;
        onBytes(0, res);
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(value);
            got += value.length;
            onBytes(got, res);
        }
        const all = new Uint8Array(got);
        let at = 0;
        for (const p of parts) { all.set(p, at); at += p.length; }
        try { localStorage.setItem(SIZE_KEY, String(got)); } catch (e) { /* next time guesses again */ }
        await loader.step(0.86, "Reading the list…");
        return JSON.parse(new TextDecoder().decode(all));
    }

    /* ---------- THE LOADING BAR ----------
       Up to 6%: the request is out and nothing has come back. A cold copy
       makes the server read Origins first, which takes seconds, so the bar
       creeps (never reaching 6%) and says so after a moment.
       6% to 85%: the list's bytes as they arrive, out of its size last time
       (it is about a megabyte; Content-Length can't be used, it is the
       compressed size and the bytes counted here are not).
       85% to 100%: reading it, then drawing the first rows. */
    const SIZE_KEY = "mazerats_ecshop_size";
    const loader = (() => {
        const box = $("ec-loading"), bar = box.querySelector(".ec-loading-bar"), pct = $("ec-loading-pct"), step = $("ec-loading-step");
        let v = 0, timer = 0, slowTimer = 0;
        const paint = () => {
            bar.style.setProperty("--fill", v.toFixed(3));
            const n = Math.floor(v * 100);
            pct.textContent = n + "%";
            box.setAttribute("aria-valuenow", String(n));
        };
        const set = (value, label) => {
            v = Math.max(v, Math.min(1, value));
            if (label) step.textContent = label;
            paint();
        };
        // Edges towards a mark it never reaches, for a wait nothing measures.
        const creep = to => {
            clearInterval(timer);
            timer = setInterval(() => { if (v < to) { v += (to - v) * 0.04; paint(); } }, 100);
        };
        return {
            start() {
                set(0.01);
                creep(0.06);
                slowTimer = setTimeout(() => set(0, "Habbo Origins is sending today's list — this can take a few seconds…"), 1500);
            },
            bytes(got) {
                clearTimeout(slowTimer);
                clearInterval(timer);
                let total = 0;
                try { total = Number(localStorage.getItem(SIZE_KEY)) || 0; } catch (e) { /* guess */ }
                if (!total) total = 1000000;
                const share = Math.min(got / total, 0.98);
                const mb = n => (n / 1048576).toFixed(1);
                set(0.06 + 0.79 * share, `Downloading the furni list… ${mb(got)} of ${mb(Math.max(total, got))} MB`);
            },
            // Sets the bar, then gives the browser a frame to show it before blocking work.
            step(value, label) {
                clearTimeout(slowTimer);
                clearInterval(timer);
                set(value, label);
                // A background tab gets no frames at all, so a timer goes too, whichever comes first.
                return new Promise(r => {
                    let gone = false;
                    const go = () => { if (!gone) { gone = true; setTimeout(r, 0); } };
                    requestAnimationFrame(go);
                    setTimeout(go, 80);
                });
            },
            done() {
                clearInterval(timer);
                set(1, "Ready");
                setTimeout(() => {
                    $("ec-layout").classList.remove("is-loading");
                    box.classList.add("is-done");
                    setTimeout(() => { box.hidden = true; }, 300);
                }, 180);
            },
            failed(msg) {
                clearTimeout(slowTimer);
                clearInterval(timer);
                step.textContent = msg + " Trying again in a minute…";
                box.classList.add("is-failed");
            }
        };
    })();

    async function firstLoad() {
        loader.start();
        try {
            const data = await fetchData(null, got => loader.bytes(got));
            await loader.step(0.94, `Laying out ${data.items.length.toLocaleString()} furni…`);
            useData(data);
            loader.done();
            /* The plain address is kept at the edge, up to an hour behind after
               a quiet spell or a pull, so ask at once for anything newer (18
               Dec 2026, the bug scan). Nothing newer is an empty answer. */
            poll(true);
        } catch (e) {
            els.status.textContent = sayError(e) + " Retrying in a minute…";
            els.status.classList.add("is-error");
            loader.failed(sayError(e));
            setTimeout(() => { $("ec-loading").classList.remove("is-failed"); firstLoad(); }, 60000);
        }
    }

    // The auto-update: quietly ask whether Origins' list has a newer copy.
    let polling = false, lastPoll = 0;
    let codesAt = 0;       // the copy the codes on the page are from, when a save here brought them (takeCodes)
    async function poll(first) {
        if (polling || held.has("data") || !state.data || document.hidden || Date.now() - lastPoll < 60000) return;
        polling = true;
        lastPoll = Date.now();
        try {
            const next = await fetchData(state.data.checkedAt);
            // A pull or a saved code may have landed meanwhile: never swap in an older list.
            const newer = () => next.checkedAt > state.data.checkedAt && next.checkedAt >= codesAt;
            if (next && !held.has("data") && newer()) whenFree("data", () => {
                if (!newer()) return;
                const before = state.data;
                const had = new Set(before.items.map(i => i.c));
                const added = next.items.filter(i => !had.has(i.c)).length;
                useData(next);
                if (first !== true && next.builtAt !== before.builtAt) {
                    toast(added ? `Origins' list updated: ${added} new furni.` : "Origins' list updated.");
                }
            });
        } catch (e) { /* try again next time */ }
        polling = false;
    }

    /* ---------- header bits ---------- */
    function renderStatus() {
        const d = state.data;
        const n = d.items.length;
        const counts = { r: 0, u: 0, t: 0 };
        d.items.forEach(it => { counts[it.s] = (counts[it.s] || 0) + 1; });
        const kept = Object.entries(d.sources || {}).filter(([, v]) => v !== "ok").map(([k]) => k);
        els.status.classList.remove("is-error");
        els.status.innerHTML =
            `<strong>${n.toLocaleString()}</strong> furni in Habbo Origins' list, ` +
            `${counts.r.toLocaleString()} released. Checked ${esc(fmtWhen(d.checkedAt))}` +
            (fmtWhen(d.builtAt) !== fmtWhen(d.checkedAt) ? `, last changed ${esc(fmtWhen(d.builtAt))}` : "") + ". Updates itself." +
            (kept.length ? ` <span class="ec-warn">(${esc(kept.join(" and "))} couldn't be reached; using the last copy for ${kept.length > 1 ? "those" : "that"})</span>` : "");
    }

    /* The New furni added box. The summary is the latest arrival's date (and
       time, when this list saw it arrive rather than FurniIndex dating it);
       inside, every furni added in the last 7 days, or the latest day's if
       none are that recent, newest day first. */
    const addedWhen = it => {
        const t = addedAt(it);
        return it._ad ? fmtDate(new Date(t).toISOString().slice(0, 10)) : fmtWhen(t);
    };
    /* The viewer's own day for a furni with a time, as the time beside it is
       theirs; a date from FurniIndex is that date everywhere (18 Dec 2026). */
    const dayOf = it => {
        if (it._day) return it._day;
        const d = new Date(addedAt(it)), two = n => String(n).padStart(2, "0");
        return (it._day = it._ad ? d.toISOString().slice(0, 10) : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`);
    };
    function renderAdded() {
        const sum = $("ec-added-sum"), body = $("ec-added-body");
        const added = state.data.items.filter(it => addedAt(it)).sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || addedAt(b) - addedAt(a) || nameOf(a).localeCompare(nameOf(b)));
        $("ec-added-wrap").hidden = false;
        if (!added.length) {
            sum.innerHTML = '<span class="ec-added-title">New furni added:</span> <span class="ec-added-count">none recorded yet</span>';
            body.innerHTML = '<p class="ec-empty">Nothing has been added since this list started keeping track.</p>';
            return;
        }
        const latest = added[0];
        let shown = added.filter(isNew);
        if (!shown.length) shown = added.filter(it => dayOf(it) === dayOf(latest));
        const latestCount = added.filter(it => dayOf(it) === dayOf(latest)).length;
        sum.innerHTML = `<span class="ec-added-title">New furni added:</span> <strong>${esc(addedWhen(latest))}</strong>` +
            ` <span class="ec-added-count">${latestCount.toLocaleString()} furni${shown.length > latestCount ? ` · ${shown.length.toLocaleString()} in the last 7 days` : ""}</span>`;
        const days = [];
        for (const it of shown) {
            const k = dayOf(it);
            if (!days.length || days[days.length - 1].k !== k) days.push({ k, items: [] });
            days[days.length - 1].items.push(it);
        }
        put(body, days.map(day =>
            `<h3 class="ec-added-day">${esc(fmtDate(day.k))} <span>${day.items.length.toLocaleString()} furni</span></h3>` +
            `<ul class="ec-added-grid">` + day.items.map(it => {
                const q = qtyOf(it.c);
                return `<li class="ec-added-tile${q ? " in-cart" : ""}${justFound.has(it.c) ? " is-fresh" : ""}" data-c="${esc(it.c)}">
                    <button type="button" class="ec-added-find" data-find="${esc(it.c)}" title="Find ${esc(nameOf(it))} in the list">
                        <span class="ec-added-pic${it.p ? " ec-zoom" : ""}"${it.p ? ` data-zoom="${esc(it.c)}" title="Enlarge"` : ""}>${pic(it, "ec-img-sm")}</span>
                        <span class="ec-added-text"><span class="ec-added-name">${esc(nameOf(it))}</span><span class="ec-added-class">${esc(it.pc || "No product code")}</span></span>
                    </button>
                    <button type="button" class="ec-btn ec-btn-sm ec-added-add" data-add1="${esc(it.c)}" aria-label="Add one ${esc(nameOf(it))}">+1</button>
                </li>`;
            }).join("") + `</ul>`
        ).join(""));
    }

    function renderChanges() {
        const ch = (state.data.changes || []).slice(0, 10);
        els.changes.hidden = !ch.length;
        if (!ch.length) return;
        const link = c => {
            const it = state.byClass.get(c);
            return `<button type="button" class="ec-linkish" data-find="${esc(c)}">${esc(it ? nameOf(it) : c)}</button>`;
        };
        const part = (label, list) => list && list.length
            ? `<div><span class="ec-label">${label} (${list.length})</span> ${list.slice(0, 40).map(link).join(", ")}${list.length > 40 ? ` and ${list.length - 40} more` : ""}</div>` : "";
        put(els.changesBody, ch.map(x => `<div class="ec-change"><h3>${esc(fmtWhen(x.at))}</h3>` +
            part("Added", x.added) + part("Now on FurniIndex", x.released) + part("Renamed", x.renamed) +
            (x.removed && x.removed.length ? `<div><span class="ec-label">Gone (${x.removed.length})</span> ${x.removed.slice(0, 40).map(esc).join(", ")}</div>` : "") +
            `</div>`).join(""));
    }

    function renderChips() {
        const items = state.data.items;
        const counts = { popular: state.popular ? items.filter(it => state.popular.has(it.c)).length : 0, all: items.length, r: 0, new: 0, u: 0, t: 0 };
        items.forEach(it => { counts[it.s]++; if (isNew(it)) counts.new++; });
        put(els.chips, Object.entries(STATUS).map(([k, s]) =>
            (k === "popular" && !counts[k]) ? "" :
            `<button type="button" class="ec-chip ec-chip-${k}${state.filter === k ? " is-on" : ""}" data-filter="${k}" aria-pressed="${state.filter === k}"${s.title ? ` title="${esc(s.title)}"` : ""}>${esc(s.label)} <span>${counts[k].toLocaleString()}</span></button>`
        ).join(""));
    }

    /* ---------- the catalogue ---------- */
    function matches(it, words) {
        if (!words.length) return true;
        const hay = (it._h || (it._h = `${it.n} ${it.pc || (it.pm || []).join(" ")} ${it.c} ${it.d}`.toLowerCase()));
        return words.every(w => hay.includes(w));
    }

    /* Popular and Recently Added open in an order of their own, which the menu
       names; a sort picked from it is used there too (18 Dec 2026, the bug
       scan: the menu used to do nothing in those two). */
    const OWN_ORDER = { popular: "Most popular first", new: "Newest first" };
    function syncSort(f) {
        let own = els.sort.querySelector('option[value=""]');
        if (!OWN_ORDER[f]) {
            if (own) { own.remove(); els.sort.value = state.sort || "az"; }
            return;
        }
        if (!own) { own = new Option("", ""); els.sort.prepend(own); }
        own.textContent = OWN_ORDER[f];
        els.sort.value = state.sort;
    }

    function applyFilters(resetPage = true) {
        if (!state.data) return;
        const words = els.q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const kind = els.kind.value;
        // Popular is where the page opens; a search looks through everything.
        const f = (state.filter === "popular" && (words.length || !state.popular)) ? "all" : state.filter;
        syncSort(f);
        let out = state.data.items.filter(it =>
            (f === "all" || (f === "popular" ? state.popular.has(it.c) : f === "new" ? isNew(it) : it.s === f)) &&
            (!kind || it.k === kind) && matches(it, words));
        const byName = (a, b) => nameOf(a).localeCompare(nameOf(b)) || a.c.localeCompare(b.c);
        // A furni's release date is its first one; furni with no date (not on FurniIndex) go last either way.
        const released = it => (it.rd && it.rd.length ? it.rd[0] : "");
        const byDate = dir => (a, b) => {
            const x = released(a), y = released(b);
            if (!x || !y) return (!x - !y) || byName(a, b);
            return dir * x.localeCompare(y) || byName(a, b);
        };
        const own = els.sort.value === "";
        if (own && f === "popular") out.sort((a, b) => state.popular.get(a.c).rank - state.popular.get(b.c).rank);
        else if (own && f === "new") out.sort((a, b) => addedAt(b) - addedAt(a) || byName(a, b));
        else switch (els.sort.value) {
            case "za": out.sort((a, b) => byName(b, a)); break;
            case "date-desc": out.sort(byDate(-1)); break;
            case "date-asc": out.sort(byDate(1)); break;
            // Furni with no code go last.
            case "code": out.sort((a, b) => (!a.pc - !b.pc) || (a.pc || a.c).localeCompare(b.pc || b.c)); break;
            default: out.sort(byName);
        }
        // An exact product code or class name typed in goes to the top.
        const exact = els.q.value.trim().toLowerCase();
        const hit = exact && out.findIndex(it => (it.pc || "").toLowerCase() === exact || it.c.toLowerCase() === exact);
        if (hit > 0) out.unshift(out.splice(hit, 1)[0]);
        state.results = out;
        if (resetPage) state.shown = PAGE;
        renderList();
    }

    function qtyOf(c) {
        const row = state.cart.find(x => x.c === c);
        return row ? row.q : 0;
    }

    function pic(it, cls) {
        return it.p
            ? `<img class="${cls}" src="${esc(it.p)}" alt="" loading="lazy" decoding="async" data-fallback>`
            : `<span class="${cls} ec-nopic" aria-hidden="true">?</span>`;
    }

    // The code line of a furni: its code, or why there isn't one.
    const NO_CODE = "Habbo Origins publishes no product code for this furni that we can find. It can stay on your list, but it is left out of what you copy: ask staff for its code.";
    const MAYBE_CODE = "Several furni share this name and Habbo doesn't say which code is which, so it is left out of what you copy: ask staff which one it is.";
    const editBtn = it => `<button type="button" class="ec-code-edit" data-code-edit="${esc(it.c)}" aria-label="${it.pc ? "Amend" : "Add"} the product code of ${esc(nameOf(it))}">${it.pc ? "Amend" : "Add"} Product Code</button>`;
    const codeHtml = it => `<div class="ec-codeline">${codeText(it)}${editBtn(it)}</div>`;
    function codeText(it) {
        if (it.pc) return `<button type="button" class="ec-class" data-copy="${esc(it.pc)}" title="Copy the product code">${esc(it.pc)}</button>`;
        if (it.pm) return `<div class="ec-nocode" title="${esc(MAYBE_CODE)}">Code not certain: ${it.pm.length > 1 ? "one of" : "maybe"} ${it.pm.map(esc).join(", ")}</div>`;
        return `<div class="ec-nocode" title="${esc(NO_CODE)}">No product code found</div>`;
    }

    function rowHtml(it) {
        const q = qtyOf(it.c);
        const badges = [];
        if (it.s === "r") badges.push('<span class="ec-badge ec-badge-r">Released</span>');
        if (it.s === "u") badges.push(`<span class="ec-badge ec-badge-u" title="${esc(STATUS.u.title)}">Not on FurniIndex</span>`);
        if (it.s === "t") badges.push(`<span class="ec-badge ec-badge-t" title="${esc(STATUS.t.title)}">Test / placeholder</span>`);
        if (isNew(it)) badges.push(`<span class="ec-badge ec-badge-new" title="Added ${esc(fmtDate(dayOf(it)))}">New</span>`);
        if (it.fo) badges.push('<span class="ec-badge ec-badge-u" title="Seen in the game by FurniIndex, but Habbo Origins\' own data gives it no name. The class name is FurniIndex\'s.">Unnamed by Habbo</span>');
        const facts = [];
        facts.push(it.k === "w" ? "Wall" : "Floor");
        if (it.x) facts.push(`${it.x}×${it.y}`);
        if (it.rd && it.rd.length) facts.push("Released " + it.rd.map(d => esc(fmtDate(d))).join(", "));
        if (it.pc !== it.c) facts.push("Class " + esc(it.c));
        if (it.pe) facts.push('<span title="Put in on this page, not matched from Habbo\'s data">Code added by hand</span>');
        const pop = state.popular && state.popular.get(it.c);
        if (pop) facts.push(`<span class="ec-pop">On ${pop.lists.toLocaleString()} list${pop.lists === 1 ? "" : "s"}</span>`);
        if (it.u) facts.push(`<a href="${esc(it.u)}" target="_blank" rel="noopener">FurniIndex ↗</a>`);
        return `<li class="ec-row${q ? " in-cart" : ""}" data-c="${esc(it.c)}">
            ${it.p
                ? `<button type="button" class="ec-pic ec-zoom" data-zoom="${esc(it.c)}" aria-label="Enlarge the picture of ${esc(nameOf(it))}" title="Enlarge">${pic(it, "ec-img")}</button>`
                : `<div class="ec-pic">${pic(it, "ec-img")}</div>`}
            <div class="ec-info">
                <div class="ec-name">${esc(nameOf(it))} ${badges.join(" ")}</div>
                ${codeHtml(it)}
                ${it.d ? `<div class="ec-desc">${esc(it.d)}</div>` : ""}
                <div class="ec-facts">${facts.join(" · ")}</div>
            </div>
            <div class="ec-qty">
                <div class="ec-stepper">
                    <button type="button" class="ec-step" data-add="-1" aria-label="One fewer">−</button>
                    <input type="number" class="ec-qty-in" min="0" max="${MAX_QTY}" value="${q}" aria-label="Quantity of ${esc(nameOf(it))}">
                    <button type="button" class="ec-step" data-add="1" aria-label="One more">+</button>
                </div>
                <div class="ec-quick">
                    <button type="button" class="ec-btn ec-btn-sm" data-add="10">+10</button>
                    <button type="button" class="ec-btn ec-btn-sm" data-add="99">+99</button>
                    <button type="button" class="ec-btn ec-btn-sm" data-add="100">+100</button>
                </div>
            </div>
        </li>`;
    }

    function renderList() {
        const total = state.results.length;
        const vis = state.results.slice(0, state.shown);
        const none = (state.filter === "new" && !els.q.value.trim()) ? "Nothing added to Habbo Origins in the last 7 days." : "No furni match that.";
        put(els.list, vis.length ? vis.map(rowHtml).join("") : `<li class="ec-empty">${none}</li>`);
        els.count.textContent = total ? `Showing ${vis.length.toLocaleString()} of ${total.toLocaleString()}` : "";
        els.more.hidden = vis.length >= total;
        els.more.textContent = `Show more (${Math.min(PAGE, total - vis.length)})`;
    }

    // Pictures FurniIndex doesn't have become a "?" tile.
    document.addEventListener("error", e => {
        const img = e.target;
        if (img && img.tagName === "IMG" && img.hasAttribute("data-fallback")) {
            const span = document.createElement("span");
            span.className = img.className + " ec-nopic";
            span.textContent = "?";
            span.setAttribute("aria-hidden", "true");
            img.replaceWith(span);
        }
    }, true);

    /* ---------- the list being built ---------- */
    function setQty(c, q, from) {
        q = clampQty(q);
        const i = state.cart.findIndex(x => x.c === c);
        if (q <= 0) { if (i >= 0) state.cart.splice(i, 1); }
        else if (i >= 0) state.cart[i].q = q;
        else state.cart.push({ c, q });
        saveCart();
        updateCartRow(c, q);
        const tile = $("ec-added-body").querySelector(`.ec-added-tile[data-c="${CSS.escape(c)}"]`);
        if (tile) tile.classList.toggle("in-cart", q > 0);
        // Update the catalogue row in place, so typing in it keeps focus.
        const row = els.list.querySelector(`.ec-row[data-c="${CSS.escape(c)}"]`);
        if (row) {
            row.classList.toggle("in-cart", q > 0);
            const input = row.querySelector(".ec-qty-in");
            if (input && input !== from) input.value = q;
        }
    }

    /* One furni's line changed in place (18 Dec 2026, the bug scan): redrawing
       the whole list as a box was left took away the button being pressed. */
    function updateCartRow(c, q) {
        const li = els.cartList.querySelector(`.ec-cart-row[data-c="${CSS.escape(c)}"]`);
        if (q <= 0) {
            if (li) {
                const next = li.nextElementSibling || li.previousElementSibling;
                const had = li.contains(document.activeElement);
                li.remove();
                if (had) (next ? next.querySelector(".ec-remove") : els.pasteOpen).focus({ preventScroll: true });
            }
        } else if (li) li.querySelector(".ec-cart-qty").value = q;
        else els.cartList.insertAdjacentHTML("beforeend", cartRowHtml({ c, q }));
        renderCartTotals();
    }

    function renderCart() {
        put(els.cartList, state.cart.map(cartRowHtml).join(""));
        renderCartTotals();
    }

    function renderCartTotals() {
        const rows = state.cart;
        const total = rows.reduce((s, r) => s + r.q, 0);
        const missing = state.data ? rows.filter(r => !state.byClass.has(r.c)) : [];
        els.cartStats.innerHTML = rows.length
            ? `${rows.length.toLocaleString()} furni, ${total.toLocaleString()} in all` +
              (missing.length ? ` <span class="ec-warn">· ${missing.length} not in Origins' list any more</span>` : "")
            : "Nothing added yet.";
        const code = r => { const it = state.byClass.get(r.c); return it && it.pc; };
        els.csv.value = rows.filter(code).map(r => `${code(r)},${r.q}`).join("\n");
        const without = state.data ? rows.filter(r => state.byClass.has(r.c) && !code(r)) : [];
        els.nocode.hidden = !without.length;
        els.nocode.innerHTML = without.length
            ? `<span class="ec-warn">${without.length} left out, no product code known.</span> Ask staff for ${without.length === 1 ? "its code" : "their codes"}: ` +
              without.map(r => `${esc(nameOf(state.byClass.get(r.c)))} (${esc(r.c)}) ×${r.q.toLocaleString()}`).join(", ")
            : "";
    }

    function cartRowHtml(r) {
        const it = state.byClass.get(r.c);
        const gone = state.data && !it;
        return `<li class="ec-cart-row${gone ? " is-gone" : ""}" data-c="${esc(r.c)}">
                ${it && it.p
                    ? `<button type="button" class="ec-cart-pic ec-zoom" data-zoom="${esc(it.c)}" aria-label="Enlarge the picture of ${esc(nameOf(it))}" title="Enlarge">${pic(it, "ec-img-sm")}</button>`
                    : `<div class="ec-cart-pic">${it ? pic(it, "ec-img-sm") : '<span class="ec-img-sm ec-nopic">!</span>'}</div>`}
                <div class="ec-cart-info">
                    <div class="ec-cart-name">${esc(it ? nameOf(it) : r.c)}</div>
                    <div class="ec-cart-class">${it ? (it.pc ? esc(it.pc) : '<span class="ec-warn">No product code known</span>') : esc(r.c)}${gone ? ' — <span class="ec-warn">Origins no longer names this</span>' : ""}</div>
                </div>
                <input type="number" class="ec-qty-in ec-cart-qty" min="0" max="${MAX_QTY}" value="${r.q}" aria-label="Quantity of ${esc(it ? nameOf(it) : r.c)}">
                <button type="button" class="ec-remove" aria-label="Remove ${esc(it ? nameOf(it) : r.c)}">×</button>
            </li>`;
    }

    /* ---------- pasting a list back in ---------- */
    /* Also read (18 Dec 2026, the bug scan): quoted CSV, a comma at the end, and
       thousands written 1,000. A line with a quantity of 0 is reported.
       Product codes and class names both work, so an old list can be pasted in
       to get its codes; a code can have spaces in it ("a2 heart"). */
    const known = s => state.byCode.get(s) || state.byClass.get(s);
    const knownAny = s => known(s) || state.byCodeLower.get(s.toLowerCase()) || state.byLower.get(s.toLowerCase());
    function parsePasted(text) {
        const found = [], unknown = [], fixed = [], skipped = [];
        for (const raw of String(text).split(/\r?\n/)) {
            const line = raw.replace(/["\u201c\u201d]/g, "").replace(/[\s,;]+$/, "").trim();
            if (!line || /^(name_id|classname|product_?code)\s*,/i.test(line)) continue;
            // "poster 51" alone is a code, not 51 posters; "poster 51,300" is 300 of it, not 51,300 of "poster".
            const own = line.match(/^(.+?)\s*,\s*(\d+)$/);
            const m = knownAny(line) ? null : own && knownAny(own[1]) ? own : line.match(/^([^,;]+?)\s+(\d{1,3}(?:,\d{3})+)$/) ||
                line.match(/^(.+?)\s*[,;\t]\s*(\d{1,3}(?:,\d{3})+|\d+)$/) || line.match(/^(.+?)\s+(\d+)$/);
            const cls = (m ? m[1] : line).trim();
            const q = m ? clampQty(m[2].replace(/,/g, "")) : 1;
            if (!q) { skipped.push(line); continue; }
            let it = known(cls);
            if (!it) {
                it = knownAny(cls);
                if (it) fixed.push(`${cls} → ${it.pc || it.c}`);
            }
            if (it) found.push({ c: it.c, q });
            else unknown.push(cls);
        }
        return { found, unknown, fixed, skipped };
    }

    function doPaste(replace) {
        if (!state.data) return;
        const { found, unknown, fixed, skipped } = parsePasted(els.pasteText.value);
        // Nothing usable pasted must not empty the list (18 Dec 2026, the bug scan).
        const keep = replace && !found.length;
        if (replace && !keep) {
            if (state.cart.length && !confirm("Replace your whole list with the pasted one?")) return;
            state.cart = [];
        }
        for (const f of found) {
            const row = state.cart.find(x => x.c === f.c);
            if (row) row.q = clampQty(row.q + f.q);
            else state.cart.push({ c: f.c, q: f.q });
        }
        saveCart();
        renderCart();
        renderList();
        const parts = [keep ? "Nothing there could be added, so your list hasn't changed." : `${found.length} line${found.length === 1 ? "" : "s"} added.`];
        if (fixed.length) parts.push(`Spelling corrected: ${fixed.map(esc).join(", ")}.`);
        if (unknown.length) parts.push(`<span class="ec-warn">Not recognised, so left out: ${unknown.map(esc).join(", ")}</span>`);
        if (skipped.length) parts.push(`<span class="ec-warn">No quantity, so left out: ${skipped.map(esc).join(", ")}</span>`);
        els.pasteReport.innerHTML = parts.join(" ");
        if (!unknown.length && !skipped.length) els.pasteText.value = "";
    }

    /* ---------- PULL DATA (admins only) ----------
       The Warren keeps its sign-in in this browser (mazerats_admin_token);
       the button lights only when the server says that sign-in is a live
       owner or admin. Everyone else sees it greyed out. */
    const ADMIN_TOKEN_KEY = "mazerats_admin_token";
    const justFound = new Set();       // furni the last pull found, lit up in the box
    const adminToken = () => { try { return localStorage.getItem(ADMIN_TOKEN_KEY) || ""; } catch (e) { return ""; } };
    const pullBtn = $("ec-pull"), pullMsg = $("ec-pull-msg");
    async function postData(body) {
        return fetch(DATA, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-admin-token": adminToken() },
            body: JSON.stringify(body)
        });
    }
    async function checkCanPull() {
        let can = false;
        if (adminToken()) {
            try { const r = await postData({ action: "can" }); can = r.ok && !!(await r.json()).canPull; } catch (e) { /* stays grey */ }
        }
        pullBtn.disabled = !can;
        pullBtn.title = can ? "Check Habbo Origins for new furni now" : "Sign in to the Warren as an admin to pull data";
    }
    function pullSay(html, kind) {
        pullMsg.className = "ec-pull-msg" + (kind ? " is-" + kind : "");
        pullMsg.innerHTML = html;
        pullMsg.hidden = false;
    }
    async function pull() {
        if (pullBtn.disabled || pullBtn.classList.contains("is-busy")) return;
        pullBtn.classList.add("is-busy");
        pullBtn.disabled = true;
        pullBtn.querySelector(".ec-pull-label").textContent = "Pulling…";
        pullSay("Checking Habbo Origins for new furni… this takes a few seconds.", "busy");
        try {
            const r = await postData({ action: "pull" });
            const res = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(res.error || "The pull didn't work.");
            justFound.clear();
            (res.added || []).forEach(c => justFound.add(c));
            whenFree("data", () => useData(res.data));
            const n = justFound.size;
            const extra = [];
            if (res.released && res.released.length) extra.push(`${res.released.length} now on FurniIndex`);
            if (res.renamed && res.renamed.length) extra.push(`${res.renamed.length} renamed`);
            if (res.removed && res.removed.length) extra.push(`${res.removed.length} gone`);
            const also = extra.length ? ` (${extra.join(", ")})` : "";
            if (n) {
                pullSay(`<strong>New furni found!</strong> ${n.toLocaleString()} added${also}. They're lit up in the box below.`, "found");
                $("ec-added").open = true;
                toast(`New furni found! ${n.toLocaleString()} added.`);
            } else {
                pullSay(`No new furni found. Checked ${esc(fmtWhen(res.data.checkedAt))}${also}.`, "none");
            }
        } catch (e) {
            pullSay(esc(sayError(e)), "error");
        }
        pullBtn.classList.remove("is-busy");
        pullBtn.querySelector(".ec-pull-label").textContent = "Pull data";
        checkCanPull();
    }
    pullBtn.addEventListener("click", pull);
    // Signing in or out of the Warren in another tab lights or greys it here.
    addEventListener("storage", e => { if (e.key === ADMIN_TOKEN_KEY || e.key === null) checkCanPull(); });

    /* ---------- popular ---------- */
    async function loadPopular() {
        try {
            const res = await fetch(POPULAR, { cache: "no-cache" });
            if (!res.ok) return;
            const p = await res.json();
            const usable = p.lists >= POPULAR_AFTER && p.items.length >= MIN_POPULAR;
            state.popular = usable ? new Map(p.items.map((x, i) => [x.c, { lists: x.lists, qty: x.qty, rank: i }])) : null;
            if (usable && !state.filterChosen) state.filter = "popular";
            if (!usable && state.filter === "popular") state.filter = "all";
            if (state.data) whenFree("popular", () => { renderChips(); applyFilters(false); });
        } catch (e) { /* no popular view this time */ }
    }

    // A copied list counts towards Popular, once: the same list copied again is not sent.
    function sendList() {
        const items = state.cart.filter(r => state.byClass.has(r.c)).map(r => ({ c: r.c, q: r.q }));
        if (!items.length) return;
        const sig = items.map(r => r.c + "," + r.q).sort().join("|");
        try { if (localStorage.getItem(SENT_KEY) === sig) return; } catch (e) { /* send anyway */ }
        fetch(POPULAR, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) })
            .then(r => { if (r.ok) { try { localStorage.setItem(SENT_KEY, sig); } catch (e) { /* fine */ } } }, () => {});
    }

    /* ---------- events ---------- */
    let qTimer = 0;
    const qClear = $("ec-q-clear");
    const showClear = () => { qClear.hidden = !els.q.value; };
    els.q.addEventListener("input", () => { showClear(); clearTimeout(qTimer); qTimer = setTimeout(applyFilters, 120); });
    qClear.addEventListener("click", () => {
        els.q.value = "";
        showClear();
        applyFilters();
        els.q.focus();
    });
    els.q.addEventListener("keydown", e => { if (e.key === "Escape" && els.q.value) { e.preventDefault(); qClear.click(); } });
    els.kind.addEventListener("change", () => applyFilters());
    els.sort.addEventListener("change", () => { state.sort = els.sort.value; applyFilters(); });
    els.chips.addEventListener("click", e => {
        const b = e.target.closest("[data-filter]");
        if (!b) return;
        state.filter = b.dataset.filter;
        state.filterChosen = true;
        renderChips();
        applyFilters();
    });
    els.more.addEventListener("click", () => { state.shown += PAGE; renderList(); });

    /* ---------- the picture viewer ---------- */
    /* Every picture FurniIndex has of a furni: it.v is { L: { state: [rotations] },
       S: the small size's (absent = as L, null = none), i: icon }, from the list;
       furni FurniIndex draws without a page of its own have none there, and
       ecshop-data.js?views= asks FurniIndex for them (the page can't: the site's
       connect-src doesn't name FurniIndex). Habbo publishes no furni pictures
       for Origins, so FurniIndex's renders of the game's own art are the source. */
    const PICS = "https://api.furniindex.com/furni/";
    const viewer = {
        el: $("ec-viewer"), img: $("ec-v-img"), stage: $("ec-v-stage"), wait: $("ec-v-wait"),
        name: $("ec-v-name"), cls: $("ec-v-class"), fi: $("ec-v-fi"), sizes: $("ec-v-sizes"),
        zooms: $("ec-v-zooms"), shadow: $("ec-v-shadow"), count: $("ec-v-count"), thumbs: $("ec-v-thumbs"),
        dims: $("ec-v-dims"), open: $("ec-v-open"), note: $("ec-v-note"),
        it: null, v: null, size: "large", pick: 0, zoom: 0, views: new Map()
    };
    const ZOOMS = [1, 2, 3, 4];
    const SIZE_NAMES = { large: "Large", small: "Small", icon: "Icon" };
    const picUrl = (c, size, r, s, shadow) => size === "icon"
        ? PICS + encodeURIComponent(c) + "/icon"
        : `${PICS}${encodeURIComponent(c)}/${size}/r${r}/s${s}${shadow ? "" : "/noshadow"}`;
    // The way round a furni faces, as the game counts it.
    const ROT_NAMES = { 0: "facing right", 2: "facing left", 4: "facing away left", 6: "facing away right" };

    function viewsFor(size) {
        const v = viewer.v;
        if (!v) return [];
        if (size === "icon") return v.i ? [{ r: null, s: null }] : [];
        const g = size === "large" ? v.L : (v.S === undefined ? v.L : v.S);
        const out = [];
        for (const s of Object.keys(g || {}).sort((a, b) => a - b)) {
            for (const r of g[s].slice().sort((a, b) => a - b)) out.push({ r, s: +s });
        }
        return out;
    }

    function viewerSizes() {
        return ["large", "small", "icon"].filter(z => viewsFor(z).length);
    }

    function renderViewer() {
        const it = viewer.it;
        const sizes = viewerSizes();
        if (!sizes.includes(viewer.size)) viewer.size = sizes[0] || "large";
        const list = viewsFor(viewer.size);
        if (viewer.pick >= list.length) viewer.pick = 0;
        const cur = list[viewer.pick];
        const states = new Set(list.map(x => x.s)).size;
        const shadow = viewer.shadow.checked && viewer.size !== "icon";

        put(viewer.sizes, sizes.map(z =>
            `<button type="button" class="ec-chip${z === viewer.size ? " is-on" : ""}" data-size="${z}" aria-pressed="${z === viewer.size}">${SIZE_NAMES[z]}</button>`).join(""));
        const zoom = ZOOMS[viewer.zoom];
        put(viewer.zooms, ZOOMS.map((z, i) =>
            `<button type="button" class="ec-chip${i === viewer.zoom ? " is-on" : ""}" data-zoomto="${i}" aria-pressed="${i === viewer.zoom}">${z}×</button>`).join(""));
        viewer.shadow.disabled = viewer.size === "icon";

        const src = cur ? picUrl(it.c, viewer.size, cur.r, cur.s, shadow) : it.p;
        if (viewer.img.getAttribute("src") !== src) {
            viewer.img.removeAttribute("style");
            viewer.dims.textContent = "";
            viewer.img.src = src;
        } else sizeImg();
        viewer.img.alt = `${nameOf(it)}${cur && cur.r != null ? ", " + (ROT_NAMES[cur.r] || "r" + cur.r) : ""}`;
        viewer.open.href = src;

        viewer.count.textContent = list.length > 1
            ? `${list.length} pictures at this size${states > 1 ? ` · ${states} states` : ""}`
            : "";
        viewer.thumbs.hidden = list.length < 2;
        put(viewer.thumbs, list.length < 2 ? "" : list.map((x, i) =>
            `<li><button type="button" class="ec-v-thumb${i === viewer.pick ? " is-on" : ""}" data-pick="${i}" aria-pressed="${i === viewer.pick}"
                title="${esc((ROT_NAMES[x.r] || "r" + x.r) + (states > 1 ? ", state " + x.s : ""))}">
                <img src="${esc(picUrl(it.c, viewer.size === "icon" ? "large" : viewer.size, x.r, x.s, shadow))}" alt="" loading="lazy" decoding="async">
                ${states > 1 ? `<span>${x.s}</span>` : ""}
            </button></li>`).join(""));
    }

    // Whole pixels only, so the art stays crisp at every zoom.
    function sizeImg() {
        const w = viewer.img.naturalWidth, h = viewer.img.naturalHeight;
        if (!w) return;
        const zoom = ZOOMS[viewer.zoom];
        viewer.img.style.width = w * zoom + "px";
        viewer.img.style.height = h * zoom + "px";
        viewer.dims.textContent = `${w} × ${h} px${zoom > 1 ? `, shown at ${zoom}×` : ""}`;
    }
    viewer.img.addEventListener("load", () => { viewer.wait.hidden = true; sizeImg(); });
    viewer.img.addEventListener("error", () => { viewer.wait.hidden = false; viewer.wait.textContent = "FurniIndex has no picture for this one."; viewer.dims.textContent = ""; });

    function showCode(it) {
        viewer.cls.textContent = it.pc || "No product code found";
        viewer.cls.disabled = !it.pc;
        put($("ec-v-code-edit"), editBtn(it));
    }
    async function openViewer(c) {
        const it = state.byClass.get(c);
        if (!it || !it.p) return;
        Object.assign(viewer, { it, size: "large", pick: 0, v: it.v || viewer.views.get(c) || null });
        viewer.zoom = 1;
        viewer.shadow.checked = false;
        viewer.name.textContent = nameOf(it);
        showCode(it);
        viewer.fi.hidden = !it.u;
        if (it.u) viewer.fi.href = it.u;
        viewer.note.hidden = true;
        if (/^custom_book$|^writable_book$/.test(it.c)) {
            viewer.note.hidden = false;
            viewer.note.textContent = "Habbo's data has one product code for this book, with no colour versions: its look is chosen on the book itself in the game. The request is always " + (it.pc || it.c) + ",1.";
        }
        viewer.wait.hidden = true;
        viewer.img.removeAttribute("src");
        renderViewer();
        if (!viewer.el.open) {
            viewer.el.appendChild(els.toast);      // the rest of the page is behind the backdrop, and silent
            viewer.el.showModal();
        }
        if (!viewer.v) {
            viewer.wait.hidden = false;
            viewer.wait.textContent = "Finding every picture…";
            try {
                const res = await fetch(DATA + "?views=" + encodeURIComponent(c));
                const body = res.ok ? await res.json() : null;
                if (body && body.v) viewer.views.set(c, body.v);
                if (viewer.it && viewer.it.c === c) {
                    viewer.v = (body && body.v) || null;
                    renderViewer();
                }
            } catch (e) { /* the one picture we have still shows */ }
            if (viewer.it && viewer.it.c === c && viewer.img.complete && viewer.img.naturalWidth) viewer.wait.hidden = true;
        }
    }

    viewer.el.addEventListener("click", e => {
        if (e.target === viewer.el) { viewer.el.close(); return; }      // the backdrop
        const sz = e.target.closest("[data-size]");
        if (sz) { viewer.size = sz.dataset.size; viewer.pick = 0; renderViewer(); return; }
        const zm = e.target.closest("[data-zoomto]");
        if (zm) { viewer.zoom = +zm.dataset.zoomto; renderViewer(); sizeImg(); return; }
        const pk = e.target.closest("[data-pick]");
        if (pk) { viewer.pick = +pk.dataset.pick; renderViewer(); return; }
        if (e.target.closest("#ec-v-class")) {
            const code = viewer.it.pc;
            if (code) navigator.clipboard.writeText(code).then(() => toast(`Copied ${code}`), () => {});
        }
    });
    viewer.shadow.addEventListener("change", renderViewer);
    $("ec-v-close").addEventListener("click", () => viewer.el.close());
    // On the page, not the dialog: Safari gives a clicked button no focus, so the keys would miss it (18 Dec 2026).
    document.addEventListener("keydown", e => {
        if (!viewer.el.open || coder.el.open) return;
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        const n = viewsFor(viewer.size).length;
        if (n < 2) return;
        e.preventDefault();
        viewer.pick = (viewer.pick + (e.key === "ArrowRight" ? 1 : n - 1)) % n;
        const onThumb = viewer.thumbs.contains(document.activeElement);
        renderViewer();
        if (onThumb) viewer.thumbs.querySelector(".is-on").focus();
    });
    viewer.el.addEventListener("close", () => { viewer.it = null; document.body.appendChild(els.toast); });
    // Any furni picture on the page opens the viewer, ahead of its row's own click.
    document.addEventListener("click", e => {
        const z = e.target.closest && e.target.closest("[data-zoom]");
        if (!z || viewer.el.contains(z)) return;
        e.preventDefault();
        e.stopPropagation();
        openViewer(z.dataset.zoom);
    }, true);

    /* ---------- ADDING AND AMENDING CODES (22 Dec 2026, the owner's) ----------
       The button on every furni. It asks for a name and the password set in
       the Warren (EC Shop), the server says whether that is right, and only
       then does the code box show. The password goes with the save as well,
       so nothing stays unlocked: it is asked for each time. The server keeps
       a record of every change for the Warren. See ecshop-codes.js. */
    const CODES = "/.netlify/functions/ecshop-codes";
    const NAME_KEY = "mazerats_ecshop_name";
    const coder = {
        el: $("ec-code"), form: $("ec-code-form"), title: $("ec-code-title"), what: $("ec-code-what"),
        lock: $("ec-code-lock"), name: $("ec-code-name"), pass: $("ec-code-pass"),
        edit: $("ec-code-edit"), input: $("ec-code-input"), maybe: $("ec-code-maybe"),
        msg: $("ec-code-msg"), go: $("ec-code-go"), it: null, was: "", open: false, sureOf: "", busy: false,
        turn: 0        // goes up as the box opens or shuts, so a late answer can tell it isn't its box any more
    };
    const coderSay = (msg, bad) => { coder.msg.textContent = msg; coder.msg.classList.toggle("is-bad", !!bad); };
    function coderStep(open) {
        coder.open = open;
        coder.lock.hidden = open;
        coder.edit.hidden = !open;
        coder.go.textContent = open ? "Save code" : "Continue";
    }
    function openCoder(c) {
        const it = state.byClass.get(c);
        if (!it) return;
        Object.assign(coder, { it, was: it.pc || "", sureOf: "", busy: false, turn: coder.turn + 1 });
        coder.go.disabled = false;
        coder.title.textContent = (it.pc ? "Amend" : "Add") + " Product Code";
        coder.what.innerHTML = `<span class="ec-code-pic">${pic(it, "ec-img-sm")}</span><span><strong>${esc(nameOf(it))}</strong><span class="ec-code-now">Class ${esc(it.c)} · ${it.pc ? "code now: " + esc(it.pc) : "no code yet"}</span></span>`;
        coder.input.value = it.pc || "";
        coder.maybe.innerHTML = it.pm ? `<span class="ec-label">It may be</span>${it.pm.map(m => `<button type="button" class="ec-chip" data-maybe="${esc(m)}">${esc(m)}</button>`).join("")}` : "";
        coder.pass.value = "";
        try { coder.name.value = localStorage.getItem(NAME_KEY) || ""; } catch (e) { /* typed each time */ }
        coderSay("");
        coderStep(false);
        coder.el.showModal();
        (coder.name.value ? coder.pass : coder.name).focus();
    }
    // The codes as the server now has them: [class, code or codes it may be, 1 if by hand].
    function takeCodes(res) {
        const now = new Map(res.codes.map(x => [x[0], x]));
        for (const it of state.data.items) {
            const x = now.get(it.c);
            delete it.pc; delete it.pm; delete it.pe; delete it._h;
            if (!x) continue;
            if (Array.isArray(x[1])) it.pm = x[1]; else it.pc = x[1];
            if (x[2]) it.pe = 1;
        }
        /* Only the codes came, not the furni: this page has that whole copy only
           if the save was the one step since its own. Otherwise its own time
           stays, so the next ask brings the rest (22 Dec 2026, the bug scan). */
        codesAt = Math.max(codesAt, res.checkedAt);
        if (res.checkedAt === state.data.checkedAt + 1) state.data.checkedAt = res.checkedAt;
        useData(state.data);
    }
    coder.form.addEventListener("submit", async e => {
        e.preventDefault();
        if (coder.busy) return;
        const it = coder.it, turn = coder.turn, code = coder.input.value.trim();
        const name = coder.name.value.trim();
        if (coder.open && !code) { coderSay("Type the product code.", true); coder.input.focus(); return; }
        coder.busy = coder.go.disabled = true;
        coderSay(coder.open ? "Saving…" : "Checking…");
        const body = { action: coder.open ? "save" : "check", name, password: coder.pass.value, c: it.c };
        if (coder.open) Object.assign(body, { code, was: coder.was, sure: coder.sureOf === code });
        try {
            const r = await fetch(CODES, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
            const res = await r.json().catch(() => ({}));
            if (coder.turn !== turn) {      // shut meanwhile: a save still counts
                if (res.saved && res.codes) takeCodes(res);
                return;
            }
            if (!r.ok) {
                if (res.wrong) { coderStep(false); coder.pass.value = ""; coder.pass.focus(); }
                throw new Error(res.error || "That didn't work. Try again in a minute.");
            }
            if (!coder.open) {
                try { localStorage.setItem(NAME_KEY, name); } catch (err) { /* typed each time */ }
                coderStep(true);
                coderSay("");
                coder.input.focus();
                coder.input.select();
            } else if (res.confirm) {
                coder.sureOf = code;
                coder.go.textContent = "Save anyway";
                coderSay(res.confirm);
            } else {
                coder.el.close();
                if (res.codes) takeCodes(res);
                toast(res.later ? `Saved ${code}. It will show here within the hour.` : `Product code saved: ${code}`);
            }
        } catch (err) {
            if (coder.turn === turn) coderSay(!(err instanceof TypeError) ? err.message
                // The answer may be what was lost, after the code was saved (22 Dec 2026).
                : coder.open ? "The connection dropped, so this may or may not have saved. Press it again: if it did, you'll be told that's already its code."
                : "Couldn't reach the site. Check your connection and try again.", true);
        } finally {
            if (coder.turn === turn || !coder.it) coder.busy = coder.go.disabled = false;
        }
    });
    coder.input.addEventListener("input", () => {
        if (coder.sureOf) { coder.sureOf = ""; coder.go.textContent = "Save code"; coderSay(""); }
    });
    coder.maybe.addEventListener("click", e => {
        const m = e.target.closest("[data-maybe]");
        if (m) { coder.input.value = m.dataset.maybe; coder.input.dispatchEvent(new Event("input")); coder.input.focus(); }
    });
    coder.el.addEventListener("click", e => { if (e.target.closest("[data-code-close]")) coder.el.close(); });
    coder.el.addEventListener("close", () => { coder.it = null; coder.turn++; coder.pass.value = ""; });
    document.addEventListener("click", e => {
        const b = e.target.closest && e.target.closest("[data-code-edit]");
        if (b) openCoder(b.dataset.codeEdit);
    });

    els.list.addEventListener("click", e => {
        const copy = e.target.closest("[data-copy]");
        if (copy) {
            navigator.clipboard.writeText(copy.dataset.copy).then(() => toast(`Copied ${copy.dataset.copy}`), () => {});
            return;
        }
        const add = e.target.closest("[data-add]");
        if (!add) return;
        const c = add.closest(".ec-row").dataset.c;
        setQty(c, qtyOf(c) + Number(add.dataset.add));
    });
    els.list.addEventListener("input", e => {
        if (!e.target.classList.contains("ec-qty-in")) return;
        setQty(e.target.closest(".ec-row").dataset.c, e.target.value, e.target);
    });

    // Leaving the box shows what the list took: 250000 is 100000, 1.5 is 1.
    els.list.addEventListener("change", e => {
        if (e.target.classList.contains("ec-qty-in")) e.target.value = qtyOf(e.target.closest(".ec-row").dataset.c);
    });

    els.cartList.addEventListener("click", e => {
        const row = e.target.closest(".ec-cart-row");
        if (!row) return;
        if (e.target.closest(".ec-remove")) { setQty(row.dataset.c, 0); return; }
        if (!e.target.closest("input")) {
            // Clicking a line finds it in the catalogue.
            findInCatalogue(row.dataset.c);
        }
    });
    els.cartList.addEventListener("change", e => {
        if (!e.target.classList.contains("ec-cart-qty")) return;
        setQty(e.target.closest(".ec-cart-row").dataset.c, e.target.value);
    });

    function findInCatalogue(c) {
        state.filter = "all";
        els.kind.value = "";
        els.q.value = c;
        showClear();
        renderChips();
        applyFilters();
        els.q.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    [els.changesBody, $("ec-added-body")].forEach(el => el.addEventListener("click", e => {
        const add = e.target.closest("[data-add1]");
        if (add) { setQty(add.dataset.add1, qtyOf(add.dataset.add1) + 1); return; }
        const b = e.target.closest("[data-find]");
        if (b) findInCatalogue(b.dataset.find);
    }));

    // True when there is something to copy or save; says why when there isn't.
    function hasLines() {
        drawHeld();        // an update waiting for the quantity box: its codes are the ones to copy
        if (els.csv.value) return true;
        toast(state.cart.length ? "Nothing on your list has a known product code." : "Your list is empty.");
        return false;
    }
    /* The same lines as a file, furnilist_2026-12-21.txt, dated by this
       computer's clock (21 Dec 2026, the owner's). Counts towards Popular as a
       copied list does. */
    els.save.addEventListener("click", () => {
        if (!hasLines()) return;
        const d = new Date(), two = n => String(n).padStart(2, "0");
        const name = `furnilist_${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.txt`;
        const url = URL.createObjectURL(new Blob([els.csv.value + "\n"], { type: "text/plain;charset=utf-8" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        toast(`Saved as ${name}`);
        sendList();
    });
    els.copy.addEventListener("click", async () => {
        if (!hasLines()) return;
        try {
            await navigator.clipboard.writeText(els.csv.value);
            toast("List copied.");
            sendList();
        } catch (e) {
            els.csv.select();
            toast("Press Ctrl+C to copy.");
        }
    });
    els.clear.addEventListener("click", () => {
        if (!state.cart.length || !confirm("Clear the whole list?")) return;
        state.cart = [];
        saveCart();
        renderCart();
        renderList();
    });
    els.pasteOpen.addEventListener("click", () => {
        els.paste.hidden = !els.paste.hidden;
        if (!els.paste.hidden) els.pasteText.focus();
    });
    els.pasteCancel.addEventListener("click", () => { els.paste.hidden = true; els.pasteReport.textContent = ""; });
    els.pasteAdd.addEventListener("click", () => doPaste(false));
    els.pasteReplace.addEventListener("click", () => doPaste(true));

    // Another tab changed the list: follow it.
    addEventListener("storage", e => {
        if (e.key !== CART_KEY) return;
        state.cart = loadCart();
        whenFree("cart", () => { renderCart(); renderList(); });
    });

    // The auto-update.
    setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });

    renderCart();
    firstLoad();
    loadPopular();
    checkCanPull();
})();
