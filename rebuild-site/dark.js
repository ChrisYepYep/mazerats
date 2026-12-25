/* Dark mode before the first paint: the visitor's own choice, else their device's. */
(function () {
    var on = null;
    try { on = localStorage.getItem("mazerats_rebuild_dark"); } catch (e) { /* private window */ }
    if (on === null) on = matchMedia("(prefers-color-scheme: dark)").matches ? "" : "0";
    // The main look is already a dark brown, so only a real choice turns the darker one on.
    if (on === "1") document.documentElement.setAttribute("data-dark", "");
})();
