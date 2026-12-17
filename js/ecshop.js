/* /ecshop: pick furni and quantities, copy the classname,quantity list for an
   EC furni request (17 Dec 2026, the owner's).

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
    // The opening view becomes Popular once this many lists have been copied, with at least MIN_POPULAR furni on them.
    const POPULAR_AFTER = 5;
    const MIN_POPULAR = 3;
    const CART_KEY = "mazerats_ecshop_cart";
    const POLL_MS = 10 * 60 * 1000;
    const PAGE = 60;
    const MAX_QTY = 100000;

    const $ = id => document.getElementById(id);
    const els = {
        status: $("ec-status"), q: $("ec-q"), chips: $("ec-status-chips"), kind: $("ec-kind"),
        sort: $("ec-sort"), count: $("ec-count"), list: $("ec-list"), more: $("ec-more"),
        cartStats: $("ec-cart-stats"), cartList: $("ec-cart-list"), csv: $("ec-csv"), copy: $("ec-copy"),
        clear: $("ec-clear"), pasteOpen: $("ec-paste-open"), paste: $("ec-paste"), pasteText: $("ec-paste-text"),
        pasteAdd: $("ec-paste-add"), pasteReplace: $("ec-paste-replace"), pasteCancel: $("ec-paste-cancel"),
        pasteReport: $("ec-paste-report"), changes: $("ec-changes"), changesBody: $("ec-changes-body"), toast: $("ec-toast")
    };

    const STATUS = {
        popular: { label: "Popular", title: "The furni most often on copied lists" },
        all: { label: "All" },
        r: { label: "Released", title: "On FurniIndex, with a release date" },
        new: { label: "New", title: "First seen in Origins' list in the last two weeks" },
        u: { label: "Not on FurniIndex", title: "Named by Origins but not on FurniIndex (yet) — may be unreleased" },
        t: { label: "Test / placeholder", title: "Origins has no proper name for it: likely staff, test or ad furni" }
    };

    const state = {
        data: null, byClass: new Map(), byLower: new Map(),
        filter: "all", filterChosen: false, shown: PAGE, results: [],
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
    const isNew = it => state.data && it.fs > state.data.trackingSince && Date.now() - it.fs < state.data.newForMs;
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
        renderStatus();
        renderChanges();
        renderChips();
        applyFilters(false);
        renderCart();
    }

    async function fetchData(since) {
        const url = since ? `${DATA}?v=${encodeURIComponent(since)}` : DATA;
        const res = await fetch(url, { cache: "no-cache" });
        if (res.status === 204) return null;
        if (!res.ok) {
            let msg = "Couldn't load the furni list.";
            try { msg = (await res.json()).error || msg; } catch (e) { /* not JSON */ }
            throw new Error(msg);
        }
        return res.json();
    }

    async function firstLoad() {
        try {
            useData(await fetchData());
        } catch (e) {
            els.status.textContent = e.message + " Retrying in a minute…";
            els.status.classList.add("is-error");
            setTimeout(firstLoad, 60000);
        }
    }

    // The auto-update: quietly ask whether Origins' list has a newer copy.
    let polling = false, lastPoll = 0;
    async function poll() {
        if (polling || !state.data || document.hidden || Date.now() - lastPoll < 60000) return;
        polling = true;
        lastPoll = Date.now();
        try {
            const before = state.data;
            const next = await fetchData(before.checkedAt);
            if (next) {
                const had = new Set(before.items.map(i => i.c));
                const added = next.items.filter(i => !had.has(i.c)).length;
                useData(next);
                if (next.builtAt !== before.builtAt) {
                    toast(added ? `Origins' list updated: ${added} new furni.` : "Origins' list updated.");
                }
            }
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
            (d.builtAt !== d.checkedAt ? `, last changed ${esc(fmtWhen(d.builtAt))}` : "") + ". Updates itself." +
            (kept.length ? ` <span class="ec-warn">(${esc(kept.join(" and "))} couldn't be reached; using the last copy for ${kept.length > 1 ? "those" : "that"})</span>` : "");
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
        els.changesBody.innerHTML = ch.map(x => `<div class="ec-change"><h3>${esc(fmtWhen(x.at))}</h3>` +
            part("Added", x.added) + part("Now on FurniIndex", x.released) + part("Renamed", x.renamed) +
            (x.removed && x.removed.length ? `<div><span class="ec-label">Gone (${x.removed.length})</span> ${x.removed.slice(0, 40).map(esc).join(", ")}</div>` : "") +
            `</div>`).join("");
    }

    function renderChips() {
        const items = state.data.items;
        const counts = { popular: state.popular ? state.popular.size : 0, all: items.length, r: 0, new: 0, u: 0, t: 0 };
        items.forEach(it => { counts[it.s]++; if (isNew(it)) counts.new++; });
        els.chips.innerHTML = Object.entries(STATUS).map(([k, s]) =>
            ((k === "new" || k === "popular") && !counts[k]) ? "" :
            `<button type="button" class="ec-chip ec-chip-${k}${state.filter === k ? " is-on" : ""}" data-filter="${k}" aria-pressed="${state.filter === k}"${s.title ? ` title="${esc(s.title)}"` : ""}>${esc(s.label)} <span>${counts[k].toLocaleString()}</span></button>`
        ).join("");
    }

    /* ---------- the catalogue ---------- */
    function matches(it, words) {
        if (!words.length) return true;
        const hay = (it._h || (it._h = `${it.n} ${it.c} ${it.d}`.toLowerCase()));
        return words.every(w => hay.includes(w));
    }

    function applyFilters(resetPage = true) {
        if (!state.data) return;
        const words = els.q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const kind = els.kind.value;
        // Popular is where the page opens; a search looks through everything.
        const f = (state.filter === "popular" && (words.length || !state.popular)) ? "all" : state.filter;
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
        if (f === "popular") out.sort((a, b) => state.popular.get(a.c).rank - state.popular.get(b.c).rank);
        else switch (els.sort.value) {
            case "za": out.sort((a, b) => byName(b, a)); break;
            case "date-desc": out.sort(byDate(-1)); break;
            case "date-asc": out.sort(byDate(1)); break;
            case "class": out.sort((a, b) => a.c.localeCompare(b.c)); break;
            default: out.sort(byName);
        }
        // An exact class name typed in goes to the top.
        const exact = els.q.value.trim();
        const hit = exact && out.findIndex(it => it.c === exact);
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

    function rowHtml(it) {
        const q = qtyOf(it.c);
        const badges = [];
        if (it.s === "r") badges.push('<span class="ec-badge ec-badge-r">Released</span>');
        if (it.s === "u") badges.push(`<span class="ec-badge ec-badge-u" title="${esc(STATUS.u.title)}">Not on FurniIndex</span>`);
        if (it.s === "t") badges.push(`<span class="ec-badge ec-badge-t" title="${esc(STATUS.t.title)}">Test / placeholder</span>`);
        if (isNew(it)) badges.push(`<span class="ec-badge ec-badge-new" title="First seen ${esc(fmtWhen(it.fs))}">New</span>`);
        if (it.fo) badges.push('<span class="ec-badge ec-badge-u" title="FurniIndex lists it, but Origins\' texts don\'t name it">Not in Origins\' texts</span>');
        const facts = [];
        facts.push(it.k === "w" ? "Wall" : "Floor");
        if (it.x) facts.push(`${it.x}×${it.y}`);
        if (it.rd && it.rd.length) facts.push("Released " + it.rd.map(d => esc(fmtDate(d))).join(", "));
        const pop = state.popular && state.popular.get(it.c);
        if (pop) facts.push(`<span class="ec-pop">On ${pop.lists.toLocaleString()} list${pop.lists === 1 ? "" : "s"}</span>`);
        if (it.u) facts.push(`<a href="${esc(it.u)}" target="_blank" rel="noopener">FurniIndex ↗</a>`);
        return `<li class="ec-row${q ? " in-cart" : ""}" data-c="${esc(it.c)}">
            <div class="ec-pic">${pic(it, "ec-img")}</div>
            <div class="ec-info">
                <div class="ec-name">${esc(nameOf(it))} ${badges.join(" ")}</div>
                <button type="button" class="ec-class" data-copy="${esc(it.c)}" title="Copy the class name">${esc(it.c)}</button>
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
        els.list.innerHTML = vis.length ? vis.map(rowHtml).join("") : '<li class="ec-empty">No furni match that.</li>';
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
        renderCart();
        // Update the catalogue row in place, so typing in it keeps focus.
        const row = els.list.querySelector(`.ec-row[data-c="${CSS.escape(c)}"]`);
        if (row) {
            row.classList.toggle("in-cart", q > 0);
            const input = row.querySelector(".ec-qty-in");
            if (input && input !== from) input.value = q;
        }
    }

    function renderCart() {
        const rows = state.cart;
        const total = rows.reduce((s, r) => s + r.q, 0);
        const missing = state.data ? rows.filter(r => !state.byClass.has(r.c)) : [];
        els.cartStats.innerHTML = rows.length
            ? `${rows.length.toLocaleString()} furni, ${total.toLocaleString()} in all` +
              (missing.length ? ` <span class="ec-warn">· ${missing.length} not in Origins' list any more</span>` : "")
            : "Nothing added yet.";
        els.cartList.innerHTML = rows.map(r => {
            const it = state.byClass.get(r.c);
            const gone = state.data && !it;
            return `<li class="ec-cart-row${gone ? " is-gone" : ""}" data-c="${esc(r.c)}">
                <div class="ec-cart-pic">${it ? pic(it, "ec-img-sm") : '<span class="ec-img-sm ec-nopic">!</span>'}</div>
                <div class="ec-cart-info">
                    <div class="ec-cart-name">${esc(it ? nameOf(it) : r.c)}</div>
                    <div class="ec-cart-class">${esc(r.c)}${gone ? ' — <span class="ec-warn">Origins no longer names this</span>' : ""}</div>
                </div>
                <input type="number" class="ec-qty-in ec-cart-qty" min="0" max="${MAX_QTY}" value="${r.q}" aria-label="Quantity of ${esc(it ? nameOf(it) : r.c)}">
                <button type="button" class="ec-remove" aria-label="Remove ${esc(it ? nameOf(it) : r.c)}">×</button>
            </li>`;
        }).join("");
        els.csv.value = rows.map(r => `${r.c},${r.q}`).join("\n");
    }

    /* ---------- pasting a list back in ---------- */
    function parsePasted(text) {
        const found = [], unknown = [], fixed = [];
        for (const raw of String(text).split(/\r?\n/)) {
            const line = raw.trim();
            if (!line || /^name_id\s*,/i.test(line) || /^classname\s*,/i.test(line)) continue;
            const m = line.match(/^(.+?)\s*[,;\t]\s*(\d+)\s*$/) || line.match(/^(\S+)\s+(\d+)$/);
            const cls = (m ? m[1] : line).trim();
            const q = m ? clampQty(m[2]) : 1;
            if (!q) continue;
            let it = state.byClass.get(cls);
            if (!it) {
                it = state.byLower.get(cls.toLowerCase());
                if (it) fixed.push(`${cls} → ${it.c}`);
            }
            if (it) found.push({ c: it.c, q });
            else unknown.push(cls);
        }
        return { found, unknown, fixed };
    }

    function doPaste(replace) {
        if (!state.data) return;
        const { found, unknown, fixed } = parsePasted(els.pasteText.value);
        if (replace) state.cart = [];
        for (const f of found) {
            const row = state.cart.find(x => x.c === f.c);
            if (row) row.q = clampQty(row.q + f.q);
            else state.cart.push({ c: f.c, q: f.q });
        }
        saveCart();
        renderCart();
        renderList();
        const parts = [`${found.length} line${found.length === 1 ? "" : "s"} added.`];
        if (fixed.length) parts.push(`Spelling corrected: ${fixed.map(esc).join(", ")}.`);
        if (unknown.length) parts.push(`<span class="ec-warn">Not in Origins' list, so left out: ${unknown.map(esc).join(", ")}</span>`);
        els.pasteReport.innerHTML = parts.join(" ");
        if (!unknown.length) els.pasteText.value = "";
    }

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
            if (state.data) { renderChips(); applyFilters(false); }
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
    [els.kind, els.sort].forEach(el => el.addEventListener("change", () => applyFilters()));
    els.chips.addEventListener("click", e => {
        const b = e.target.closest("[data-filter]");
        if (!b) return;
        state.filter = b.dataset.filter;
        state.filterChosen = true;
        renderChips();
        applyFilters();
    });
    els.more.addEventListener("click", () => { state.shown += PAGE; renderList(); });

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
    els.changesBody.addEventListener("click", e => {
        const b = e.target.closest("[data-find]");
        if (b) findInCatalogue(b.dataset.find);
    });

    els.copy.addEventListener("click", async () => {
        if (!els.csv.value) return;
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
    els.pasteReplace.addEventListener("click", () => {
        if (state.cart.length && !confirm("Replace your whole list with the pasted one?")) return;
        doPaste(true);
    });

    // Another tab changed the list: follow it.
    addEventListener("storage", e => {
        if (e.key !== CART_KEY) return;
        state.cart = loadCart();
        renderCart();
        renderList();
    });

    // The auto-update.
    setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });

    renderCart();
    firstLoad();
    loadPopular();
})();
