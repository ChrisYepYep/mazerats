/* The preview link's page (origins-preview.html?k=<key>, 16 Dec 2026): one
   Origins News draft, read by its key, drawn as origins.habbo.com would
   show it (js/origins-render.js). ?view=list shows it in the Community
   list instead. */
(function () {
    "use strict";
    const root = document.getElementById("oa-root");
    if (!root || typeof OriginsRender === "undefined") return;
    const esc = OriginsText.esc;
    const q = new URLSearchParams(location.search);
    const key = q.get("k") || "";
    const view = q.get("view") === "list" ? "list" : "article";
    const say = text => { root.innerHTML = `<p class="oa-preview-msg">${esc(text)}</p>`; };

    if (!/^[a-f0-9]{24}$/.test(key)) { say("This preview link is missing its key."); return; }
    // A time limit (16 Dec 2026, the bug scan): a read that hung left "Loading the draft…" up for ever.
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 15000) : 0;
    fetch(`/.netlify/functions/origins-drafts?preview=${encodeURIComponent(key)}`, { cache: "no-store", signal: ctl ? ctl.signal : undefined })
        .then(r => r.json().then(body => ({ ok: r.ok, body })))
        .then(({ ok, body }) => {
            clearTimeout(timer);
            if (!ok) { say(body && body.error ? body.error : "This draft couldn't be opened."); return; }
            document.title = `${body.title || "Draft"} (draft preview)`;
            root.innerHTML = OriginsRender.pageHtml(body, view, { ribbon: "Draft mock-up, not yet on Habbo Origins" });
            // The other view, one click away: the ribbon would hide it, so a quiet link under the footer.
            const other = view === "list" ? "article" : "list";
            const p = document.createElement("p");
            p.style.cssText = "text-align:center;margin:0 0 60px";
            p.innerHTML = `<a href="?k=${esc(key)}${other === "list" ? "&view=list" : ""}" style="color:#7fc2e4;text-decoration:underline;cursor:pointer">See it ${other === "list" ? "in the Community list" : "as its own page"}</a>`;
            root.appendChild(p);
        })
        .catch(() => say("This draft couldn't be opened just now. Try again in a minute."));
})();
