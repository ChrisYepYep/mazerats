/* The Warren's EC Shop section (22 Dec 2026, the owner's): the password that
   lets somebody add or amend a product code on /ecshop, every code changed
   (with Put back), and the record of who changed what. The server side, and
   what is kept, is netlify/functions/ecshop-codes.js. */
(function () {
    "use strict";
    const panel = document.querySelector('.admin-panel[data-panel="ecshop"]');
    if (!panel) return;
    const app = panel.querySelector("#es-app");
    const URL_ = "/.netlify/functions/ecshop-codes";
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const token = () => (typeof window.AdminToken === "function" && window.AdminToken()) || "";
    const when = v => { const d = new Date(v); return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); };

    let data = null, status = "", asked = 0, acting = 0;

    async function call(method, body, q) {
        const tok = token();
        const res = await fetch(URL_ + (q || ""), {
            method, headers: { "Content-Type": "application/json", "x-admin-token": tok },
            body: body ? JSON.stringify(body) : undefined
        });
        const d = await res.json().catch(() => ({}));
        if (res.status === 401 && tok === token() && window.AdminLockOut) window.AdminLockOut();
        if (!res.ok) throw new Error(d.error || "Request failed: " + res.status);
        return d;
    }
    async function load() {
        if (acting) return;   // the change under way answers with the whole list
        const mine = ++asked;
        if (!data) app.innerHTML = '<p class="admin-empty">Loading…</p>';
        try {
            const d = await call("GET");
            if (mine !== asked) return;
            data = d; status = "";
            draw();
        } catch (e) {
            if (mine !== asked) return;
            // The list, and a password half typed, stay up (26 Dec 2026, the bug scan): one failed Refresh took both.
            if (data) { status = `Couldn't read it just now, so this is the last copy. ${e.message}`; draw(); }
            else app.innerHTML = `<p class="admin-empty" role="alert">${esc(e.message)}</p>`;
        }
    }

    const code = c => (c ? `<code>${esc(c)}</code>` : "no code");
    function logRow(r) {
        const furni = r.n ? `${esc(r.n)} <span class="ih-meta">${esc(r.c)}</span>` : esc(r.c || "");
        const who = r.admin ? `${esc(r.by)} (Warren)` : esc(r.by || "No name");
        const [title, more] =
            r.type === "add" ? [`Added a code to ${furni}`, code(r.to)] :
            r.type === "amend" ? [`Amended ${furni}`, `${code(r.from)} → ${code(r.to)}`] :
            r.type === "put-back" ? [`Put back ${furni}`, `${code(r.from)} → ${code(r.to)}`] :
            r.type === "set-password" ? ["Set the password", ""] :
            r.type === "remove-password" ? ["Turned code changes off", ""] :
            ["Wrong password", r.c ? "for " + esc(r.c) : ""];
        return `<div class="ih-row es-row${r.type === "wrong-password" ? " is-wrong" : ""}" title="${esc(r.agent || "")}">
            <span class="ih-text"><span class="ih-name">${title}</span><span class="ih-meta">${more ? more + " · " : ""}by ${who}${r.took ? ` · taken from ${esc(r.took)}` : ""}</span></span>
            <span class="es-when">${esc(when(r.at))}</span></div>`;
    }
    // Redrawn with a password half typed kept, and the keyboard's place.
    function draw(clearPass) {
        const d = data;
        const box = app.querySelector("#es-pass"), typed = box && !clearPass ? box.value : "";
        const at = document.activeElement, inside = !!at && app.contains(at), inBox = inside && at === box;
        app.innerHTML = `
            <form class="es-lock" id="es-form">
                <p class="es-lock-now">${d.set
                    ? `<b>Code changes are on.</b> Password set ${esc(when(d.setAt))} by ${esc(d.setBy)}. It can't be shown again, only changed.`
                    : `<b>Code changes are off.</b> Nobody can add or amend a code until a password is set.`}</p>
                ${d.owner ? `<label><span class="ctl-label">${d.set ? "New password" : "Password"}</span>
                    <input type="password" class="ctl-input" id="es-pass" minlength="${d.minPassword}" maxlength="72" autocomplete="new-password" required></label>
                    <button type="submit" class="admin-action-pill admin-pill-solid">${d.set ? "Change password" : "Set password"}</button>
                    ${d.set ? '<button type="button" class="admin-action-pill admin-pill-danger" data-off>Turn off</button>' : ""}`
                    : '<p class="es-lock-now">Only an owner can change the password.</p>'}
            </form>
            <p class="ih-status" role="status">${esc(status)}</p>
            <h3 class="admin-subheading es-h">Codes changed by hand (${d.edits.length})</h3>
            <div class="ih-list">${d.edits.length ? d.edits.map(e => `<div class="ih-row es-row">
                ${e.p ? `<span class="ih-thumb"><img src="${esc(e.p)}" alt="" loading="lazy" decoding="async"></span>` : ""}
                <span class="ih-text"><span class="ih-name">${esc(e.n || e.c)}</span>
                    <span class="ih-meta">${code(e.code)} · ${e.auto ? "was " + code(e.auto) : "had no code"} · class ${esc(e.c)}</span>
                    <span class="ih-meta">${esc(e.by)}, ${esc(when(e.at))}</span></span>
                <button type="button" class="admin-action-pill" data-back="${esc(e.c)}">Put back</button></div>`).join("")
                : '<p class="ih-empty">None yet.</p>'}</div>
            <h3 class="admin-subheading es-h">Everything, newest first</h3>
            <div class="ih-list">${d.log.length ? d.log.map(logRow).join("") : '<p class="ih-empty">Nothing yet.</p>'}</div>
            ${d.more ? '<button type="button" class="admin-action-pill es-older" data-older>Show older</button>' : ""}
            <p class="admin-hint">Names are what people typed, so they're only as good as their word. Wrong passwords are kept for 90 days, changes for good.</p>`;
        const now = app.querySelector("#es-pass");
        if (now && typed) now.value = typed;
        if (inside) ((inBox && now) || panel.querySelector("#es-refresh")).focus({ preventScroll: true });
    }
    async function act(body, done, btn) {
        if (acting) return;
        const mine = acting = ++asked;
        if (btn) btn.disabled = true;
        let ok = false;
        try {
            const d = await call("POST", body);
            if (mine !== asked) return;   // logged out meanwhile
            data = d; status = done; ok = true;
        } catch (e) {
            if (mine !== asked) return;
            status = e.message;
        } finally { if (acting === mine) acting = 0; }
        if (data) draw(ok && body.action === "set-password");
    }
    const ask = (html, opts) => (typeof window.AdminConfirm === "function" ? window.AdminConfirm(html, opts) : Promise.resolve(false));

    app.addEventListener("submit", e => {
        e.preventDefault();
        const box = app.querySelector("#es-pass");
        if (box && box.value) act({ action: "set-password", password: box.value }, "Password set. Give it to whoever may change codes.", e.submitter);
    });
    app.addEventListener("click", async e => {
        const back = e.target.closest("[data-back]"), off = e.target.closest("[data-off]");
        const older = e.target.closest("[data-older]");
        if (older) {
            older.disabled = true;
            const from = data;
            try {
                const d = await call("GET", null, "?before=" + encodeURIComponent(from.log[from.log.length - 1].at));
                if (data !== from) return;
                data.log.push(...d.log); data.more = d.more; status = "";
            } catch (er) { if (data !== from) return; status = er.message; }
            if (data) draw();
            return;
        }
        if (back) {
            const row = data && data.edits.find(x => x.c === back.dataset.back);
            if (!row || !(await ask(`Put <b>${esc(row.n || row.c)}</b> back to ${row.auto ? esc(row.auto) : "having no matched code"}?`))) return;
            act({ action: "put-back", id: row.c }, "Put back.", back);
        } else if (off) {
            if (await ask("Turn code changes off? Nobody can add or amend a code until a new password is set. Codes already changed stay.", { danger: true })) act({ action: "remove-password" }, "Code changes are off.", off);
        }
    });
    panel.querySelector("#es-refresh").addEventListener("click", load);
    window.AdminEcshopReload = load;
    window.AdminEcshopReset = () => { asked++; acting = 0; data = null; status = ""; app.innerHTML = ""; };
    load();
})();
