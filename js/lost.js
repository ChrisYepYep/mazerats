/* The 404 page's two jobs before it shows "lost" (2 Dec 2026, the owner's).

   1. A NEAR MISS FOR THE ATLAS goes to /wizard. netlify.toml redirects the
      common words (/hogwarts, /atlas, /wizzard...) but only exactly as
      written, in lower case. Here the path is lowercased, stripped of
      punctuation, and compared with the same words allowing a letter or two
      wrong, so /Hogwarts, /HOGWRTS, /sorcerer or /wizrd land on the atlas too.
      Only a single-segment path is tried: /maze/<id> and the like are real
      addresses gone stale, not words for the atlas.

   2. ANY OTHER ADDRESS is reported to the Warren's Errors tab as a "404"
      (kind "notfound"), the address being the report, so the owner can see
      what people try. Not for the robots' usual probing (.php, wp-admin,
      .env and so on), and js/error-report.js already sends nothing for a
      browser that says it is automated.

   Loaded in the 404 page's <head>, straight after js/error-report.js, so a
   redirect happens before anything is drawn. */
(function () {
    "use strict";
    var WORDS = ["hogwarts", "hogwart", "hogwartsmap", "atlas", "sorcerer", "sorcerers", "sorcerersatlas",
        "thesorcerersatlas", "wizard", "wizards", "wizardmap", "wizzard"];

    // Levenshtein distance, stopping early once it is past `max`.
    function distance(a, b, max) {
        if (Math.abs(a.length - b.length) > max) return max + 1;
        var prev = [], cur, i, j;
        for (j = 0; j <= b.length; j++) prev[j] = j;
        for (i = 1; i <= a.length; i++) {
            cur = [i];
            var best = i;
            for (j = 1; j <= b.length; j++) {
                cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                if (cur[j] < best) best = cur[j];
            }
            if (best > max) return max + 1;
            prev = cur;
        }
        return prev[b.length];
    }

    // Whether the path is a try at the atlas.
    function atlasWord(path) {
        var seg = String(path || "").replace(/^\/+|\/+$/g, "");
        if (!seg || seg.indexOf("/") !== -1) return false;
        try { seg = decodeURIComponent(seg); } catch (e) { /* as typed */ }
        var w = seg.toLowerCase().replace(/\.html?$/, "").replace(/[^a-z]/g, "");
        if (w.length < 4) return false;
        for (var i = 0; i < WORDS.length; i++) {
            // One letter wrong for a short word, two for a longer one.
            var max = WORDS[i].length <= 6 ? 1 : 2;
            if (distance(w, WORDS[i], max) <= max) return true;
        }
        return false;
    }

    var PROBE = /\.(?:php\d?|aspx?|jsp|cgi|env|git|sql|bak|zip|tar|gz|ya?ml|ini|log|xml)(?:$|[/?])|\/wp-|\/\.|cgi-bin|phpmyadmin|xmlrpc|\/admin\b|\/vendor\//i;

    // For tools/test-lost.js.
    window.__mrLost = { atlasWord: atlasWord, PROBE: PROBE };

    var path = location.pathname;
    if (atlasWord(path)) {
        try { if (window.MazeErrors && window.MazeErrors.leaving) window.MazeErrors.leaving("/wizard"); } catch (e) { /* only a courtesy */ }
        location.replace("/wizard");
        return;
    }
    // The address they tried, shown on the page as text (the 404's "No page at ...").
    function showPath() {
        try {
            var box = document.getElementById("lost-path"), text = document.getElementById("lost-path-text");
            if (!box || !text) return;
            var shown = path;
            try { shown = decodeURI(path); } catch (e) { /* as it came */ }
            if (shown.length > 80) shown = shown.slice(0, 77) + "...";
            text.textContent = shown;
            box.hidden = false;
        } catch (e) { /* the page reads fine without it */ }
    }
    if (typeof document !== "undefined") {
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showPath);
        else showPath();
    }

    if (PROBE.test(path)) return;
    try { if (window.MazeErrors && typeof window.MazeErrors.notFound === "function") window.MazeErrors.notFound(path); } catch (e) { /* never */ }
})();
