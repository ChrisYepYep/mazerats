/* set before the first tile's asked for */
/* the walking page goes by the Warren's Christmas Hallway switch (settings.hallwayXmas, off unless he turns it on; 29 Nov 2026, his: not the
   site's skin any more), which js/hallway.js passes in as ?xmas=1; the editor by its own Christmas button */
(function () { try { if (/[?&]xmas=1/.test(location.search)) { window.hallwayXmas = true; return; } window.hallwayXmas = !window.HALLWAY_PLAY && localStorage.getItem("hallway-editor-xmas") === "1"; } catch (e) { window.hallwayXmas = false; } })();
window.hwTrack = n => { try { const p = window.parent !== window ? window.parent : window; if (p.Track && p.Track.event) p.Track.event(n); } catch (e) { /* not counted */ } };
