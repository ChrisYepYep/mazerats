/* The Sorcerer's Atlas, as a thing that can be drawn and moved about.

   Two pages need this and need it to agree with itself: /wizard, where a
   visitor reads the map (js/wizard.js), and the atlas panel in the admin,
   where it is edited (js/admin-wizard.js). An editor that drew the map even
   slightly differently from the page would be an editor you cannot trust —
   you would arrange a name until it looked right and find it somewhere else
   on the site. So the drawing, the panning, the zooming and the zoom bands
   all live here, once, and both pages are thin layers of their own concerns
   on top: hover cards and room sheets on one, dragging and trail-drawing on
   the other.

   Three ideas hold it up.

   ONE COORDINATE SPACE. Everything on the map is stored as a percentage of
   the map's own width and height, and the whole lot lives inside a single
   element that is panned and scaled as one. So a room label is positioned
   once, when it is drawn, and never repositioned: pan and zoom are a
   transform on its great-grandparent. That is also why the names stay crisp
   at every zoom — they are real text being re-rendered, not pixels being
   enlarged.

   ZOOM IS A RANGE, NOT A NUMBER. Every layer, room and trail carries a band
   of zoom levels it is drawn at. A painting of the forest belongs at the far
   end and wants to be gone by the time you are among the trees; the names of
   the rooms among those trees are the other way round. Crossing a band edge
   fades rather than switches, so nothing pops.

   ZOOM IS RELATIVE TO THE WINDOW. Zoom 1 is the whole map fitted to whatever
   it is being read in — not a fixed number of pixels. A band set on a
   desktop therefore means the same thing on a phone, and the same thing in
   the editor's small frame as on the full-width page, which it would not if
   the numbers were pixel scales.

   Usage:

       const view = WizardMap({ stage, canvas, onRoomClick, onRoomHover });
       view.setData(payload);   // { map, rooms, paths, layers }
       view.flyTo(x, y, 2.5);

   The caller owns the markup — see wizard.html and the atlas panel in
   warren.html for the elements this expects to find inside `stage`. */
window.WizardMap = function WizardMap(options) {
    const stage = options.stage;
    const canvas = options.canvas;
    const layersEl = canvas.querySelector(".wiz-layers");
    const trailsEl = canvas.querySelector(".wiz-trails");
    const roomsEl = canvas.querySelector(".wiz-rooms");

    // Whether this instance pans and zooms in response to the pointer. The
    // editor turns dragging off while it is in a mode where a drag means
    // something else — moving a room, shaping a trail — and does its own
    // panning from the space bar and the scroll wheel instead.
    let panEnabled = options.pan !== false;

    let map = defaultMap();
    let rooms = [];
    let paths = [];
    let layers = [];
    let reveals = [];

    // Every drawn thing that carries a zoom band, paired with its element,
    // so applyBands has one flat list to walk rather than three.
    let banded = [];
    const roomEls = new Map();
    const pathEls = new Map();
    const layerEls = new Map();

    function defaultMap() {
        return { width: 2000, height: 1125, minZoom: 1, maxZoom: 6, footprintSpacing: 2.2, footprintSize: 1 };
    }

    // ---------- the view ----------

    let fit = 1;
    let zoom = 1;
    let panX = 0;
    let panY = 0;

    /* The map fitted to the stage with a little room to spare. The margin is
       not decoration: a room's label is centred on its point and spills
       either side of it, so a name near the right-hand edge — Astronomy
       Tower, Gryffindor Hall — extends past the map's own boundary and,
       fitted exactly, is cut in half by the frame. */
    const FIT_MARGIN = 0.94;

    /* The stage's size, kept by a ResizeObserver rather than measured (30 Nov
       2026, the /wizard scan). clampPan asks on every frame of every glide,
       pan and twenty-second reveal walk, and each getBoundingClientRect there
       was a layout read; the observer is told when the size actually
       changes, which is also the one moment the map has to refit (see
       stageResized, below). Measured while there is no observer, or before
       its first answer. */
    let stageBox = null;
    /* Inside the frame's border (1 Dec 2026, the bug scan): the canvas sits
       in the padding box, and measuring the border box put the map 2px off
       centre with its far edges 4px under the frame. */
    function stageSize() {
        if (stageBox) return stageBox;
        return { w: stage.clientWidth, h: stage.clientHeight };
    }
    // Where the padding box starts on screen, for turning a screen point into one on the stage.
    function stageOrigin() {
        const box = stage.getBoundingClientRect();
        return { left: box.left + stage.clientLeft, top: box.top + stage.clientTop };
    }

    function computeFit() {
        const { w, h } = stageSize();
        if (!w || !h) return 1;
        return Math.min(w / map.width, h / map.height) * FIT_MARGIN;
    }

    /* Keeps the map in the window. Smaller than the stage in an axis, it is
       centred in that axis; bigger, it is held so no edge comes inside the
       stage. Done per-axis rather than as one rule because at most zoom
       levels the map is wider than the frame and shorter than it at the same
       time, and a single rule has to be wrong about one of them. */
    function clampedPan(px, py, atZoom) {
        const { w, h } = stageSize();
        const scale = fit * atZoom;
        const mapW = map.width * scale;
        const mapH = map.height * scale;
        return {
            x: mapW <= w ? (w - mapW) / 2 : Math.min(0, Math.max(w - mapW, px)),
            y: mapH <= h ? (h - mapH) / 2 : Math.min(0, Math.max(h - mapH, py))
        };
    }

    /* The stage size the view was last drawn in (30 Nov 2026, the scan): a
       resize finds the middle the reader was looking at from this, not from
       the stage's new size, which by then has already changed under the pan. */
    let drawnIn = null;

    function clampPan() {
        const held = clampedPan(panX, panY, zoom);
        panX = held.x;
        panY = held.y;
        drawnIn = stageSize();
    }

    /* Where a screen point on the map is, for a position in per cent: the
       inverse of screenToPct, worked out from the view rather than measured,
       so a caller checking every frame where something is (the reveal card in
       js/wizard.js) reads no layout at all (30 Nov 2026). Relative to the
       stage's own top-left corner. */
    function pctToStage(xPct, yPct) {
        const scale = fit * zoom;
        return { x: panX + (xPct / 100) * map.width * scale, y: panY + (yPct / 100) * map.height * scale };
    }

    /* ---------- gliding ----------

       Where the view is going, as against where it is. Every zoom used to be
       applied the instant it was asked for, which on a wheel with notches is
       a series of jumps and on the buttons is a hard cut — and on a map, a
       cut costs you your place, because the thing you were looking at is
       suddenly a different size and somewhere else.

       So the view keeps a target and eases towards it. Exponential easing
       rather than a fixed-length tween, because the two things asking are
       very different: a button press is one big step, and a trackpad sends
       dozens of tiny ones a frame apart. A tween would have to be restarted
       by every one of those and would never finish; easing towards whatever
       the latest target is handles both, and settles at the same rate either
       way.

       Framerate-independent on purpose: the per-frame fraction is derived
       from the time actually elapsed, so this eases at the same speed on a
       144Hz screen as on a 60Hz one rather than four times faster. */
    const GLIDE_RATE = 0.24;    // of the remaining distance, per 60Hz frame
    const GLIDE_SNAP = 0.0005;  // close enough to call it arrived
    let wantZoom = zoom;
    let wantPanX = panX;
    let wantPanY = panY;
    let gliding = 0;
    let lastFrame = 0;

    /* The rate the CURRENT glide is easing at, which is GLIDE_RATE for
       everything the reader does themselves and slower for the one thing the
       map does to them.

       Revealing a secret passage flies the view across the castle and down
       onto it, and at the ordinary rate that is over in about a third of a
       second — which reads as the map having cut, not travelled, and loses
       the reader their place exactly the way an uneased zoom does. The point
       of that movement is to be followed, so it is given its own rate rather
       than the one tuned for a trackpad.

       Reset by every glide that does not ask for a rate, so a slow flight
       cannot leak into the next thing the reader scrolls. */
    let glideRate = GLIDE_RATE;

    // After anything that moves the view directly — a drag, a resize — so the
    // glide does not pull it back to where it was going before.
    function settle() {
        wantZoom = zoom;
        wantPanX = panX;
        wantPanY = panY;
        glideRate = GLIDE_RATE;
        if (gliding) { cancelAnimationFrame(gliding); gliding = 0; }
    }

    /* A reader who has asked for reduced motion is cut to the new view
       rather than glided to it (2 Oct 2026). The reveal already honoured
       that (calmly() in js/wizard.js), but search, "Leads to", the +/-
       buttons, the wheel and the arrow keys all came through here and still
       eased for a third of a second. Asked each time, not once, so turning
       the setting on with the page open is obeyed straight away. */
    const reducedMotion = () => !!(typeof window !== "undefined" && window.matchMedia
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    function glideTo(nextZoom, nextPanX, nextPanY, rate) {
        if (reducedMotion()) {
            const held = clampedPan(nextPanX, nextPanY, nextZoom);
            zoom = nextZoom;
            panX = held.x;
            panY = held.y;
            settle();
            applyTransform();
            return;
        }
        wantZoom = nextZoom;
        const held = clampedPan(nextPanX, nextPanY, nextZoom);
        wantPanX = held.x;
        wantPanY = held.y;
        // The newest request decides the rate, in flight or not: a reader who
        // scrolls during a slow reveal gets their own scroll at the ordinary
        // speed rather than being made to wait out the cinema.
        glideRate = rate > 0 ? rate : GLIDE_RATE;
        if (gliding) return;
        lastFrame = performance.now();
        gliding = requestAnimationFrame(step);
    }

    function step(now) {
        const dt = Math.min(64, now - lastFrame) || 16.7;
        lastFrame = now;
        // 1 - (1 - rate)^frames: the fraction of the gap to close given how
        // many 60Hz frames' worth of time has actually passed.
        const k = 1 - Math.pow(1 - glideRate, dt / 16.7);
        zoom += (wantZoom - zoom) * k;
        panX += (wantPanX - panX) * k;
        panY += (wantPanY - panY) * k;
        const done = Math.abs(wantZoom - zoom) < wantZoom * GLIDE_SNAP
            && Math.abs(wantPanX - panX) < 0.4 && Math.abs(wantPanY - panY) < 0.4;
        if (done) {
            zoom = wantZoom;
            panX = wantPanX;
            panY = wantPanY;
            gliding = 0;
        }
        applyTransform();
        if (!done) gliding = requestAnimationFrame(step);
    }

    function applyTransform() {
        clampPan();
        const scale = fit * zoom;
        canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
        /* The scale, published for anything inside the canvas that must NOT
           be scaled by it — the editor's trail handles, which have to stay
           the same size on screen at every zoom, because a grab handle that
           shrinks to a pixel when you zoom out is a grab handle you cannot
           grab. They divide by this. */
        /* Written only when it has actually changed, which during a pan is
           never.

           A custom property set on the canvas invalidates the computed style
           of everything inside it, and inside it is every room, every trail
           and every footprint on the map — several hundred elements asked to
           recompute because a number they mostly do not use was reassigned
           the same value. The transform above costs nothing by comparison:
           that is one compositor property on one element. */
        /* AND ON THE PUBLIC PAGE IT IS SET ON THE ROOMS ALONE (30 Nov 2026,
           the /wizard scan). It still changed on every frame of every zoom,
           pinch and reveal walk, and on the canvas that restyled all ~2,100
           elements of the map each time: 1.4s of style work in 120 frames on
           a throttled phone, against 0.1s. The rooms' finger pads are the
           only thing on that page that read it (css/wizard.css); the
           editor's handles live elsewhere in the canvas and keep it there. */
        if (scaleVar === null || Math.abs(scale - scaleVar) > 1e-6) {
            (options.scaleVarOn === "rooms" ? roomsEl : canvas).style.setProperty("--wiz-scale", scale);
            scaleVar = scale;
        }
        /* Bands are a function of ZOOM ALONE — how faint a thing is depends
           on how far in the map is, never on where it is pointed. So a pure
           pan leaves every one of them exactly as it was, and recomputing
           them is a pass over every room, trail and picture on the sheet to
           write back the numbers already there.

           That is a few hundred elements, and it did not matter while the
           view only moved in short eased bursts. It matters now that a reveal
           walks the camera along a passage for twenty seconds: measured at
           5.6ms a frame idle against 10.4ms while following, with stalls up
           to 81ms — which is exactly the hitching that gets described as the
           camera glitching.

           Memoised on the zoom it was last done at. Cleared by render(),
           because new elements need their bands whatever the zoom is doing. */
        /* The tolerance is deliberately not a hair's breadth. An eased zoom
           never quite stops moving — it approaches its target asymptotically
           — so a threshold of 1e-4 is met on every frame for several seconds
           and the memo never engages at all. A hundredth of a zoom level
           moves a band's opacity by about three per cent at this map's fade
           width, which is nothing anybody can see, and it is the difference
           between the pass running once and running two hundred times. */
        if (bandedAtZoom === null || Math.abs(zoom - bandedAtZoom) > 0.01) applyBands();
        ensureDetail();
        scheduleLayerSizes();
        if (options.onView) options.onView(zoom);
    }

    /* Zooms about a point on the screen — the cursor, or the middle of a
       pinch — so the thing under it stays under it. Without this, a wheel
       zoom walks whatever you were looking at off the edge of the window,
       which on a map is the difference between exploring and hunting. */
    /* Zooms about a point on the screen — the cursor, or the middle of a
       pinch — so the thing under it stays under it.

       The arithmetic works from where the view is GOING, not from where it
       currently is. That is what lets three quick notches of the wheel add
       up to three notches: worked from the lagging live value, each one
       would be measured against a view still travelling from the last, and
       the three together would land short. */
    /* Zoom by a FACTOR — a notch of the wheel, a press of +, a double click.

       This exists because "one and a half times bigger" has to mean one and
       a half times bigger than where the view is HEADING, not than where it
       has got to so far. Multiplying the live value was fine while zooming
       was instant, since the two were the same number; now that the view
       eases, three quick notches measured against a value still catching up
       with the first one land at 1.4x instead of 2.5x. Two of the three
       notches simply went missing, which felt exactly like a dropped input.

       Every caller that used to write zoomTo(getZoom() * f) wants this. */
    function zoomBy(factor, screenX, screenY, opts) {
        return zoomTo(wantZoom * factor, screenX, screenY, opts);
    }

    function zoomTo(next, screenX, screenY, { smooth = true } = {}) {
        const limit = Math.max(map.minZoom || 1, Math.min(map.maxZoom || 6, next));
        if (limit === wantZoom) return;
        const box = stageOrigin(), size = stageSize();
        const sx = screenX == null ? size.w / 2 : screenX - box.left;
        const sy = screenY == null ? size.h / 2 : screenY - box.top;
        const before = fit * wantZoom;
        const after = fit * limit;
        const toPanX = sx - ((sx - wantPanX) / before) * after;
        const toPanY = sy - ((sy - wantPanY) / before) * after;
        if (!smooth) {
            zoom = limit;
            panX = toPanX;
            panY = toPanY;
            settle();
            applyTransform();
            return;
        }
        glideTo(limit, toPanX, toPanY);
    }

    /* Puts a point on the map in the middle of the frame, at a given zoom.
       Used by search, by the exits inside a room's sheet, by a /wizard/<id>
       link arriving cold, and by the editor's room list. */
    function flyTo(xPct, yPct, toZoom, { smooth = true, rate = 0 } = {}) {
        // A place that is not a number would leave the pan NaN for good.
        if (!Number.isFinite(xPct) || !Number.isFinite(yPct)) return;
        /* And a zoom that is not a number keeps the one the view has (26 Oct
           2026): NaN passed the clamp below untouched and left the scale, and
           with it every pan after, NaN for good. revealTarget in js/wizard.js
           works one out from the revealed records' zoom bands, which are
           whatever was stored. */
        if (toZoom != null && !Number.isFinite(toZoom)) toZoom = null;
        const { w, h } = stageSize();
        const target = toZoom == null ? wantZoom
            : Math.max(map.minZoom || 1, Math.min(map.maxZoom || 6, toZoom));
        const scale = fit * target;
        const toPanX = w / 2 - (xPct / 100) * map.width * scale;
        const toPanY = h / 2 - (yPct / 100) * map.height * scale;
        if (!smooth) {
            zoom = target;
            panX = toPanX;
            panY = toPanY;
            settle();
            applyTransform();
            return;
        }
        glideTo(target, toPanX, toPanY, rate);
    }

    /* A point on the screen as a position on the map, in the same per cent
       the records are stored in. The inverse of everything above, and what
       every drag in the editor is ultimately doing. */
    function screenToPct(clientX, clientY) {
        const box = stageOrigin();
        const scale = fit * zoom;
        return {
            x: ((clientX - box.left - panX) / scale) / map.width * 100,
            y: ((clientY - box.top - panY) / scale) / map.height * 100
        };
    }

    // ---------- zoom bands ----------

    /* How wide the fade either side of a band edge is, as a fraction of the
       edge's own zoom. A tenth: wide enough that nothing blinks, narrow
       enough that two things swapping over do not both sit there at half
       strength for a whole turn of the wheel. */
    const FADE = 0.1;

    // How faint a thing its own zoom band would have hidden is drawn in the
    // editor. Faint enough to read as absent, solid enough to click.
    const GHOST_OPACITY = 0.28;

    /* 0 outside the band, 1 well inside it, and a ramp across the edges. The
       ramp is what makes a forest become a clearing full of names rather
       than cutting to one. */
    /* atZoom defaults to the zoom the map is actually at, which is what the
       page always wants. It is a parameter because the GIF maker asks the
       same question about a zoom the map is NOT at — "what would be visible
       three quarters of the way through this animation" — and asking it
       here rather than working it out again there is what keeps one answer
       to it. */
    function bandOpacity(item, atZoom) {
        const z = atZoom == null ? zoom : atZoom;
        const from = item.fromZoom;
        const to = item.toZoom;
        let opacity = 1;
        if (from != null) {
            const edge = from * FADE;
            opacity = Math.min(opacity, edge ? (z - from + edge) / (edge * 2) : (z >= from ? 1 : 0));
        }
        if (to != null) {
            const edge = to * FADE;
            opacity = Math.min(opacity, edge ? (to + edge - z) / (edge * 2) : (z <= to ? 1 : 0));
        }
        return Math.max(0, Math.min(1, opacity));
    }

    // The zoom the bands on screen were worked out for, and the scale last
    // published as --wiz-scale. Null for either means "do it regardless".
    // See applyTransform.
    let bandedAtZoom = null;
    let scaleVar = null;

    function applyBands() {
        bandedAtZoom = zoom;
        for (const entry of banded) {
            let opacity = bandOpacity(entry.item);
            if (entry.item.opacity != null) opacity *= Number(entry.item.opacity);
            /* An unwalked room's dimming, which the stylesheet asks for
               (wizard.css, data-status="unwalked") but this inline opacity
               always overrode (5 Oct 2026, the bug scan): applied here. */
            if (entry.item.status === "unwalked") opacity *= 0.7;
            /* The editor shows what a band hides, at a ghost of its
               strength: a name you have set to appear at 3× is a name you
               have to be able to find again at 1× in order to change your
               mind about it. On the public page there is nothing to change
               your mind about, so hidden is hidden.

               Flagged with a class as well as a number, so the stylesheet
               can mark a ghost as one — an outline that says "this is not
               really here" — without having to guess at an opacity. */
            const ghosted = !!(options.revealHidden && opacity < GHOST_OPACITY);
            if (ghosted) opacity = GHOST_OPACITY;
            entry.el.classList.toggle("is-ghost", ghosted);
            entry.el.style.opacity = opacity;
            /* Faded out is not just invisible, it is not there: without this
               a room name at zero opacity still swallows the hover and the
               click meant for the painting drawn over it. */
            const gone = opacity <= 0.02;
            entry.el.classList.toggle("is-gone", gone);
            /* And out of the keyboard's way (30 Sept 2026). pointer-events
               only stops the mouse: a name faded out by its band was still a
               button in the Tab order, so tabbing across the map at low zoom
               stopped on dozens of invisible rooms, each read out by name.
               Taken out of the order and the accessibility tree while gone,
               and put back the moment it returns. Rooms only — nothing else
               banded is focusable. */
            if (entry.el.dataset.kind === "room") {
                if (gone) {
                    /* Focus does not go down with it (30 Sept 2026). A room
                       that fades out while it has the keyboard would leave
                       focus on something invisible and out of the Tab order,
                       so it is handed to the stage, the map itself, where the
                       next Tab carries on from. */
                    if (document.activeElement === entry.el) {
                        try { stage.focus({ preventScroll: true }); } catch (err) { stage.focus(); }
                    }
                    entry.el.tabIndex = -1;
                    entry.el.setAttribute("aria-hidden", "true");
                } else if (entry.el.hasAttribute("aria-hidden") && !entry.el.dataset.arriving) {
                    /* `arriving` is a revealed room still waiting for its
                       moment in the walk (markFound in js/wizard.js); it is
                       put back in the order when it lands, not here. */
                    entry.el.removeAttribute("tabindex");
                    entry.el.removeAttribute("aria-hidden");
                }
            }
        }
    }

    // ---------- drawing ----------

    /* A trail's control points are the few places its curve actually turns —
       that is all tools/slice-map.js keeps, and all the editor asks anyone
       to drag. Catmull-Rom puts the curve back through them: it passes
       THROUGH its control points rather than being pulled toward them, which
       is the property that matters when the points were read off a line that
       already existed. */
    function sampleCurve(points, perSegment) {
        if (points.length < 2) return points.slice();

        /* Two things were making some trails curve sweetly and others kink,
           and both of them are here rather than in the points themselves.

           The first is the parameterisation. This was UNIFORM Catmull-Rom —
           every span of the curve given an equal share of the parameter
           regardless of how long it actually is. That is well behaved only
           while the control points are evenly spaced, and on this map they
           are not: a trail with a bend near one end has a short span and a
           long one, and uniform spacing makes the curve overshoot the short
           span and swing wide coming out of it. That overshoot is the
           jankiness — a curve bulging past its own corner and doubling
           back. CENTRIPETAL spacing (the square root of each span's length)
           is the standard cure and is provably free of the cusps and self
           -intersections uniform spacing produces.

           The second is that x and y are not the same unit. Both are
           percentages, but x is a percentage of 5400 and y of 4600, so a
           curve computed directly on them is computed in a space stretched
           by 17% one way — which tilts every tangent and is why a trail
           running diagonally looked lumpier than the same trail running
           flat. Put into square units first, and taken back out at the end. */
        const k = map.width / map.height;
        const P = points.map(([x, y]) => [x * k, y]);

        /* The ends are REFLECTED rather than doubled. A doubled end sits on
           top of its neighbour, which is a span of zero length — fine under
           uniform spacing, a division by zero under centripetal. Reflecting
           gives the end a straight run-in instead, which is also a better
           shape: the trail leaves its room heading where it is going. */
        const first = [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]];
        const last = [2 * P[P.length - 1][0] - P[P.length - 2][0],
                      2 * P[P.length - 1][1] - P[P.length - 2][1]];
        const p = [first, ...P, last];

        const knot = (a, b, t) => {
            const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
            // Never zero, or the interpolation below divides by nothing.
            return t + Math.max(Math.sqrt(d), 1e-4);
        };

        const out = [];
        for (let i = 1; i < p.length - 2; i++) {
            const p0 = p[i - 1], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2];
            const t0 = 0;
            const t1 = knot(p0, p1, t0);
            const t2 = knot(p1, p2, t1);
            const t3 = knot(p2, p3, t2);

            for (let s = 0; s < perSegment; s++) {
                const t = t1 + (s / perSegment) * (t2 - t1);
                // Barry-Goldman: three nested linear blends, which is the
                // form that takes an uneven knot spacing without special
                // casing anything.
                const mix = (A, B, ta, tb) => {
                    const w = (tb - t) / (tb - ta);
                    return [A[0] * w + B[0] * (1 - w), A[1] * w + B[1] * (1 - w)];
                };
                const a1 = mix(p0, p1, t0, t1);
                const a2 = mix(p1, p2, t1, t2);
                const a3 = mix(p2, p3, t2, t3);
                const b1 = mix(a1, a2, t0, t2);
                const b2 = mix(a2, a3, t1, t3);
                const c = mix(b1, b2, t1, t2);
                out.push([c[0] / k, c[1]]);
            }
        }
        out.push(points[points.length - 1]);
        return out;
    }

    /* Steps along the curve dropping a footprint every `spacing`, each one
       turned to face the way the walk is going, and set to the left or the
       right of the line rather than on it.

       By arc length, not by control point: the samples above are evenly
       spaced in the curve's own parameter, which bunches them up on tight
       corners and spreads them out on straights. Prints laid down at those
       samples would crowd every bend on the map.

       `avoid` is the list of room labels. A print landing inside one is
       dropped rather than moved — the trail simply steps over the writing
       and picks up on the other side, which is what the original drawing
       does and is far less distracting than a footprint printed across
       somebody's name. */
    function footprintsAlong(points, spacingPct, strideP, avoid, pad, opts) {
        const uniform = !!(opts && opts.uniform);
        const backwards = !!(opts && opts.backwards);
        const curve = backwards ? sampleCurve(points, 12).slice().reverse() : sampleCurve(points, 12);
        const prints = [];
        /* Percentages of two different dimensions are not the same distance,
           so a step measured in "per cent" has to be measured in per cent of
           ONE of them. Width, arbitrarily but consistently: the alternative
           is a trail whose prints bunch up as it turns from horizontal to
           vertical. */
        const aspect = map.height / map.width;
        const dist = (a, b) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * aspect);
        const stride = strideP == null ? 0 : strideP;
        let carried = 0;
        let step = 0;
        for (let i = 1; i < curve.length; i++) {
            const from = curve[i - 1];
            const to = curve[i];
            const segment = dist(from, to);
            if (!segment) continue;
            const angle = Math.atan2((to[1] - from[1]) * aspect, to[0] - from[0]) * 180 / Math.PI;
            let along = spacingPct - carried;
            while (along <= segment) {
                const t = along / segment;
                /* Left foot, right foot. Somebody walking does not put both
                   feet on the line they are walking along, and prints all
                   dead centre read as a dotted rule rather than as
                   footsteps. The offset is perpendicular to the direction of
                   travel and alternates with each step.

                   Unless the trail asks for a marching line instead, in
                   which case every print is the same foot on the same side.
                   That reads as a direction rather than as somebody's walk,
                   which is what it is for: a route you are being shown the
                   way along, not one somebody wandered. */
                const side = uniform ? -1 : (step % 2 ? 1 : -1);
                const nx = -((to[1] - from[1]) * aspect) / segment * side * stride;
                const ny = ((to[0] - from[0]) / segment) * side * stride / aspect;
                const x = from[0] + (to[0] - from[0]) * t + nx;
                const y = from[1] + (to[1] - from[1]) * t + ny;
                if (!coversText(x, y, avoid, pad)) {
                    prints.push({ x, y, angle, foot: side > 0 ? "right" : "left", step });
                }
                step++;
                along += spacingPct;
            }
            carried = (carried + segment) % spacingPct;
        }
        return prints;
    }

    /* Whether a point falls on a room's name.

       The boxes are worked out from the same numbers the stylesheet letters
       the label with — 22px of Caveat at the room's own size, and a
       character of that hand averaging 0.44 of its size — so what this
       thinks a name occupies is what a name occupies. Given a little margin
       either way, because a footprint touching the tail of a "y" is still a
       footprint on the writing. */
    function coversText(x, y, boxes, pad) {
        if (!boxes) return false;
        /* The print's own size, not just where its middle is. A footprint
           centred a hair outside a name still lies across it — half of the
           sprite is thirty pixels — so the box is grown by half a print
           before the test. This is what takes the last handful of
           overlapping prints to none. */
        const px = pad ? pad.x : 0;
        const py = pad ? pad.y : 0;
        for (const box of boxes) {
            if (x > box.x0 - px && x < box.x1 + px && y > box.y0 - py && y < box.y1 + py) return true;
        }
        return false;
    }

    /* Measured off the labels themselves, not estimated from how many
       letters they have.

       The estimate was close and close was not good enough: six prints in
       five hundred still landed on a name, which is six too many for the one
       rule this is supposed to enforce. offsetWidth is the element's size in
       the canvas's own coordinates — the transform that pans and zooms the
       map does not affect it — so these are the exact numbers, in the exact
       units the trails are laid in.

       Which is why drawRooms runs before drawTrails: the names have to
       exist to be measured. */
    /* How near a trail is allowed to get to a name, as a percentage of the
       sheet's width.

       This was two numbers written into this function — 0.3 and 0.35 — and
       there was no way to change them without editing the script. It is the
       single setting that decides whether the map reads as tidy or as
       cramped, so it belongs to the map: `labelGap` on the map record, and
       `gap` on any one trail that wants to differ from it.

       Measured in the width for BOTH directions, then converted, so a gap
       of 0.4 is the same distance on the paper whichever way the trail
       comes in. The old pair were not — 0.3 across and 0.35 down are, on a
       sheet 5400 by 4600, 16px and 16px by luck rather than by intent, and
       any change to either would have broken the match silently. */
    const DEFAULT_LABEL_GAP = 0.34;

    function gapFor(path) {
        const own = path && path.gap;
        const value = own == null || own === "" ? map.labelGap : own;
        const gap = Number(value);
        return Number.isFinite(gap) && gap >= 0 ? gap : DEFAULT_LABEL_GAP;
    }

    // The same clearance stated in each axis's own percentage.
    function gapPad(gap) {
        return { x: gap, y: gap * (map.width / map.height) };
    }

    function labelBoxes() {
        const boxes = [];
        for (const room of rooms) {
            const el = roomEls.get(room.id);
            if (!el) continue;
            /* Times the room's own size, because offsetWidth does not
               include it. A label is lettered by scaling the element — ×2
               for ENTRANCE, ×0.85 for a classroom — and a transform is
               applied after layout, so offsetWidth reports the size the
               element would have been WITHOUT it. Taken at face value, every
               large name was measured at half what it actually covers, which
               is exactly where the prints were still landing. */
            const scale = room.size || 1;
            const halfW = el.offsetWidth * scale / 2 / map.width * 100;
            const halfH = el.offsetHeight * scale / 2 / map.height * 100;
            // The raw extent of the writing. The clearance around it is
            // added per trail, since each one may ask for its own — see
            // gapFor.
            boxes.push({
                x0: room.x - halfW, x1: room.x + halfW,
                y0: room.y - halfH, y1: room.y + halfH
            });
        }
        return boxes;
    }

    /* The parchment, twice.

       The sheet the map opens on only ever has to look right at the size it
       is drawn — the whole map in a window — and a scan big enough to hold
       up at 6x is several times the file. Paying for that on the first
       paint would be paying for detail nobody has asked to see yet.

       So the big one is fetched the first time somebody zooms past
       backgroundDetailZoom, and left in place afterwards: it is the same
       picture, so a second visit to that zoom has nothing to load. The
       small sheet stays underneath rather than being swapped out, which is
       what makes the arrival invisible — there is never a moment with no
       paper, however slow the fetch.

       A zoom band would have been the obvious way to do this and is the
       wrong one: bands are opacity, and an <img> at opacity 0 has already
       been downloaded. */
    let bgEl = null;
    let detailEl = null;

    function ensureDetail() {
        if (detailEl || !bgEl || !map.backgroundDetail) return;
        const at = Number(map.backgroundDetailZoom) || 2.5;
        if (zoom < at) return;
        const el = document.createElement("img");
        el.className = "wiz-bg wiz-bg-detail";
        el.alt = "";
        // Faded in on load, not on creation: a picture revealed before it
        // has decoded is a blank rectangle over the paper.
        el.addEventListener("load", () => el.classList.add("is-in"));
        el.src = map.backgroundDetail;
        bgEl.after(el);
        detailEl = el;
    }

    /* ---------- pictures at the size they are drawn (30 Sept 2026) ----------

       The castle, the lake and the rest were loaded as the originals: 8.5MB
       for ten pictures, 4MB of it the castle alone, on the page's opening
       view, where the castle is drawn about 800px across (1,708 in the
       original). Measured on a 1920x1080 screen, the opening view now asks
       for 2.3MB. So each picture
       now comes through the image CDN at the width it is actually drawn on
       screen — its share of the map, times the map's scale at this zoom,
       times the screen's pixel density — rounded up to one of a few set
       widths, so that nearly every zoom lands on a copy already cached.

       Why not once, sized for the deepest zoom? Because the deepest zoom
       (map.maxZoom, 8) needs more than the originals have: on an ordinary
       1920x1080 screen the castle is over 3,000px across by then, against an
       original 1,708px wide. So a small copy first, and a bigger one only
       when the reader zooms past what the one on screen covers — fetched
       aside and swapped in once it has arrived, so the picture never blanks
       — and past the largest set width, the original itself. Upward only: a
       copy already here is never swapped for a smaller one.

       PNG throughout (fm=png), asked for by name. Left to choose, the CDN
       picks WebP or AVIF by what the browser accepts, and lossy compression
       on pencil line art is exactly where it shows. Not for a picture that
       is not one of ours (a full address rather than a path on this site):
       the CDN only fetches from here. A copy the CDN comes back narrower
       than asked is the whole original, since it never enlarges, and that
       picture is done. A copy that fails to load falls back to the original. */
    /* 1280 and 1536 added 2 Nov 2026: on a phone's opening view the castle
       is drawn about 1,230 device pixels across even at 2x density (1,300
       to 1,350 on the larger phones), just past 1024, and fell to the
       4.1MB original where a 1280 copy is 2.4MB. Its original is 1,708
       wide, so above 1536 it is the original that comes, as before. */
    const LAYER_WIDTHS = [256, 384, 512, 768, 1024, 1280, 1536];
    const layerRes = new Map();         // <img> -> { layer, asked, full, latest }
    let layerResTimer = 0;
    let layersSizedFor = 0;             // the scale x density they were last sized for

    function viaCdn(src) {
        return typeof src === "string" && src.charAt(0) === "/" && src.charAt(1) !== "/"
            && !src.startsWith("/.netlify/images");
    }

    /* The screen's pixel density, counted no higher than 3 (2 Nov 2026).
       A cap of 2 halved a 3x phone's opening view (8.8MB to 4.6MB) but the
       castle and trees came out visibly softer side by side, and the owner
       approved the saving only if it changed nothing a visitor sees. So 3,
       which is every phone as before; 2 is the switch if softer is ever
       acceptable. */
    const MAX_DENSITY = 3;

    // The scale the pictures should be sized for: wherever the view is going
    // if it is on its way somewhere, so a glide in to 8x asks once, for 8x.
    function layerScale() {
        const density = Math.min(MAX_DENSITY, Math.max(1, window.devicePixelRatio || 1));
        return fit * Math.max(zoom, wantZoom) * density;
    }

    function layerWanted(layer) {
        const w = Number(layer.w);
        // No width set means drawn at its own size, which only the original has.
        if (!(w > 0)) return Infinity;
        return w / 100 * map.width * layerScale();
    }

    function layerCopy(layer, wanted) {
        const width = LAYER_WIDTHS.find(t => t >= wanted);
        if (!width || !viaCdn(layer.image)) return { src: layer.image, asked: Infinity };
        const q = new URLSearchParams({ url: layer.image, w: String(width), fm: "png" });
        return { src: `/.netlify/images?${q.toString()}`, asked: width };
    }

    /* Whether a picture is on screen, or within a screen of it: worked out
       from where it is on the sheet, so asking reads no layout. A picture
       is centred on its x/y; its height is its own h, or its width at the
       picture's own shape once that is known. */
    function layerNearView(el, layer) {
        const { w: sw, h: sh } = stageSize();
        const wPct = Number(layer.w) || 0;
        if (!(wPct > 0) || !sw) return true;
        const ratio = el.naturalWidth ? el.naturalHeight / el.naturalWidth : 1;
        const hPct = Number(layer.h) > 0 ? Number(layer.h) : wPct * ratio * map.width / map.height;
        const a = pctToStage((layer.x || 0) - wPct / 2, (layer.y || 0) - hPct / 2);
        const b = pctToStage((layer.x || 0) + wPct / 2, (layer.y || 0) + hPct / 2);
        return b.x > -sw && a.x < 2 * sw && b.y > -sh && a.y < 2 * sh;
    }
    let layersWaiting = false;

    function sizeLayer(el) {
        const state = layerRes.get(el);
        if (!state || state.full) return;
        /* The picture's own width, learned from a copy that came back
           narrower than asked: the image service never enlarges, so that is
           the original's size, and any copy at least that wide is the
           original over again, made a PNG (30 Nov 2026, the /wizard scan:
           two JPEG layers came back 4-5 times their own weight). From then
           on the original itself is what is asked for. */
        if (el.complete && el.naturalWidth && state.asked !== Infinity && el.naturalWidth < state.asked - 1) state.natural = el.naturalWidth;
        const wanted = layerWanted(state.layer);
        if (state.asked >= wanted) return;
        /* Not for a picture nowhere near the frame (30 Nov 2026): the larger
           copy was fetched for every picture on the sheet, so zooming in
           anywhere downloaded the castle's 4MB original off screen. It is
           asked for when the view comes near it (see scheduleLayerSizes). */
        /* But never with nothing at all (1 Dec 2026, the bug scan): a far picture that had never had a src stayed blank for half a
           second or more after the reader zoomed out to it. It gets the smallest copy now (loading="lazy" keeps that cheap), and only
           the upgrade waits for the view to come near. */
        if (!layerNearView(el, state.layer)) {
            layersWaiting = true;
            if (!el.getAttribute("src")) {
                const first = layerCopy(state.layer, 1);
                state.asked = first.asked;
                state.latest = first.src;
                if (first.asked === Infinity) state.full = true;
                el.src = first.src;
            }
            return;
        }
        let next = layerCopy(state.layer, wanted);
        if (state.natural && next.asked !== Infinity && next.asked >= state.natural) next = { src: state.layer.image, asked: Infinity };
        state.asked = next.asked;
        state.latest = next.src;
        if (next.asked === Infinity) state.full = true;
        // Nothing on screen yet (or still arriving): just point it at the new one.
        if (!el.getAttribute("src") || !el.complete) { el.src = next.src; return; }
        const aside = new Image();
        /* Decoded before it is swapped in (30 Nov 2026), so a big picture's
           decode does not land inside a frame of the glide that asked for it. */
        const swap = () => { if (state.latest === next.src && layerRes.get(el) === state) el.src = next.src; };
        aside.onload = () => {
            if (aside.naturalWidth && next.asked !== Infinity && aside.naturalWidth < next.asked - 1) state.natural = aside.naturalWidth;
            if (aside.decode) aside.decode().then(swap, swap); else swap();
        };
        aside.onerror = () => {
            if (state.latest !== next.src || layerRes.get(el) !== state) return;
            state.full = true;
            el.src = state.layer.image;
        };
        aside.src = next.src;
    }

    function sizeLayers() {
        clearTimeout(layerResTimer);
        layerResTimer = 0;
        layersSizedFor = layerScale();
        layersWaiting = false;
        for (const el of layerRes.keys()) sizeLayer(el);
    }

    /* From applyTransform, which runs every frame of a glide: only when the
       view has gone in further than the pictures were sized for, and only
       once it has stopped asking for a moment, so a wheel spun in fetches the
       copy for where it ends rather than one for every notch on the way. */
    function scheduleLayerSizes() {
        // Or a picture left at its small copy because it was off screen,
        // once the view has stopped moving somewhere new.
        if (!layerRes.size || (layerScale() <= layersSizedFor * 1.001 && !layersWaiting)) return;
        clearTimeout(layerResTimer);
        layerResTimer = setTimeout(sizeLayers, 200);
    }

    function drawLayers() {
        layersEl.innerHTML = "";
        layerEls.clear();
        layerRes.clear();
        clearTimeout(layerResTimer);
        layerResTimer = 0;

        /* The paper goes in here, with the pictures, and that is the whole
           reason this exists rather than the parchment simply being the
           frame's background.

           A blend mode blends an element with its backdrop — but only as
           far down as the nearest ancestor that forms a stacking context,
           and there were two of them in the way: this sheet (z-index 1) and
           the canvas (transformed). The parchment was painted outside both,
           so a picture set to "multiply" was multiplying against nothing and
           looked exactly like a picture set to "normal".

           Painted as the first thing inside this sheet, the paper is part of
           the same backdrop the pictures are drawn onto, and a blend reaches
           it. The sheet keeps its stacking context, which matters: it is
           what stops a picture's own layer order escaping and putting it
           above the room names. */
        const paper = document.createElement("div");
        paper.className = "wiz-paper";
        layersEl.appendChild(paper);

        // The uploaded background, where there is one, sits on the paper and
        // under the pictures — so a picture blends into whichever of the two
        // is beneath it.
        bgEl = null;
        detailEl = null;
        if (map.background) {
            const bg = document.createElement("img");
            bg.className = "wiz-bg";
            bg.src = map.background;
            bg.alt = "";
            layersEl.appendChild(bg);
            bgEl = bg;
            // In case the map is redrawn while already zoomed in.
            ensureDetail();
        }

        for (const layer of layers) {
            // Hidden means off the public map but still here in the editor,
            // where it has to be findable in order to be put back. Same rule
            // as a hidden room.
            if (layer.hidden && !options.revealHidden) continue;
            /* And a layer with no picture is the editor's business alone
               (26 Oct 2026): on the public map it came out as a dashed box
               with the file name in it. Skipped the same way. */
            if (!layer.image && !options.revealHidden) continue;
            const el = document.createElement(layer.image ? "img" : "div");
            // className first. Set after, it wiped the classes added before
            // it — which is why a hidden picture never looked hidden.
            el.className = "wiz-layer";
            if (layer.hidden) el.classList.add("is-hidden-room");
            el.dataset.kind = "layer";
            el.dataset.id = layer.id;
            if (layer.image && options.revealHidden) {
                /* The editor keeps the originals: a picture being placed
                   wants every pixel it has, and the GIF maker
                   (js/wizard-gif.js) draws its frames from these very
                   elements at whatever zoom it likes. */
                el.src = layer.image;
            } else if (layer.image) {
                /* No src yet: sizeLayers gives it one, a moment from now
                   (see the end of this function). */
                const state = { layer, asked: 0, full: false, latest: "" };
                layerRes.set(el, state);
                el.addEventListener("load", () => {
                    if (state.asked !== Infinity && el.naturalWidth && el.naturalWidth < state.asked) state.full = true;
                });
                el.addEventListener("error", () => {
                    if (el.getAttribute("src") === layer.image) return;
                    state.full = true;
                    state.asked = Infinity;
                    el.src = layer.image;
                });
            }
            if (layer.image) {
                /* Named in the editor, decorative on the public page (2 Oct
                   2026). A layer's name is the file it was uploaded as —
                   "pencil-castle-medium", "crest-huffle" — and a screen
                   reader on /wizard was reading all ten of them out. The
                   rooms carry the map's real names; the drawings are
                   scenery. */
                el.alt = options.revealHidden ? (layer.name || "") : "";
                el.loading = "lazy";
                el.decoding = "async";
                /* An <img> is draggable by default, and that default eats
                   the gesture. Press an image and move a pixel and the
                   browser starts dragging the PICTURE — a ghost of it
                   following the cursor, ready to be dropped into another
                   window — which cancels the click and double-click that
                   would have followed.

                   It went unnoticed while every press on a picture began an
                   editor drag, because that calls preventDefault and the
                   native drag never got started. Locked pictures decline the
                   press, so there was nothing left to suppress it, and
                   double-clicking a picture in the editor stopped working
                   while double-clicking a room — a <div>, not natively
                   draggable — carried on.

                   Off on the public map too, where dragging a piece of the
                   castle out of the page was never something to offer. */
                el.draggable = false;
            } else {
                // A layer with no picture yet is still a real record with a
                // real position, and the editor has to be able to find it in
                // order to give it one.
                el.classList.add("is-blank");
                el.textContent = layer.name || "Untitled layer";
            }
            applyLayerVisual(el, layer);
            layersEl.appendChild(el);
            layerEls.set(layer.id, el);
            banded.push({ el, item: layer });
        }
        /* Sized in a microtask rather than here: render() draws the sheet at
           whatever zoom it happens to be at, and the page then sets its
           opening view straight after, in the same task (load in
           js/wizard.js). Sized now, the pictures would be asked for at 1x
           and again a moment later for the opening zoom. */
        if (layerRes.size) queueMicrotask(sizeLayers);
    }

    /* Everything about how a picture sits and looks, in one place.

       Called when the map is drawn and again on every change the editor
       makes, so what you see while dragging a slider is exactly what the
       page will show — there is no second code path that could disagree.

       BLEND is the one worth explaining. A picture dropped on parchment
       looks like a picture dropped on parchment: a rectangle of somebody
       else's paper. Multiplied or darkened into it, the paper's own grain
       and stains show through and it reads as part of the sheet — which is
       what makes an illustration on a map look drawn on rather than glued
       on. It is the single most useful control here and the reason the
       others exist. */
    function applyLayerVisual(el, layer) {
        el.style.left = (layer.x || 0) + "%";
        el.style.top = (layer.y || 0) + "%";
        el.style.width = layer.w ? layer.w + "%" : "";
        el.style.height = layer.h ? layer.h + "%" : "";
        el.style.zIndex = layer.z == null ? "" : layer.z;
        el.style.mixBlendMode = layer.blend || "";

        /* The picture's own turn and flip, on top of the centring the
           stylesheet does. Written here in full rather than left to CSS
           because a transform is one property: setting rotate from script
           would throw away the translate that centres it. */
        const flipX = layer.flipX ? -1 : 1;
        const flipY = layer.flipY ? -1 : 1;
        el.style.transform = `translate(-50%, -50%) rotate(${layer.rotation || 0}deg)`
            + (flipX < 0 || flipY < 0 ? ` scale(${flipX}, ${flipY})` : "");

        // Only the filters actually set: an empty filter list is cheaper
        // than a string of no-ops, and a no-op blur still forces the
        // browser to rasterise the layer separately.
        const filters = [];
        if (layer.grayscale) filters.push(`grayscale(${layer.grayscale})`);
        if (layer.sepia) filters.push(`sepia(${layer.sepia})`);
        if (layer.brightness != null && layer.brightness !== 1) filters.push(`brightness(${layer.brightness})`);
        if (layer.contrast != null && layer.contrast !== 1) filters.push(`contrast(${layer.contrast})`);
        if (layer.saturate != null && layer.saturate !== 1) filters.push(`saturate(${layer.saturate})`);
        if (layer.blur) filters.push(`blur(${layer.blur}px)`);

        /* An ink edge around the picture, for the ones that need to be told
           apart from the paper rather than blended into it.

           The house crests are why this exists. Three of them are drawn in
           deep red, green and blue and sit at 3.4:1 to 6.7:1 against the
           parchment; the fourth is Hufflepuff, which is gold, and gold on
           tan measures 1.09:1 — the same brightness as the sheet it is lying
           on. No blend mode and no filter fixes that, because there is
           nothing dark in the picture to work with. What separates it from
           the paper has to come from outside the picture, and an inked
           outline is what a drawn map would have used anyway.

           Two shadows rather than one: a tight dark line for the edge and a
           wider faint one under it, which is what stops the first reading as
           a sticker cut-out. Both are scaled to how big the picture is drawn
           on the sheet, not left in fixed pixels — a 1px line around a crest
           is an outline, and the same 1px around the castle would be
           invisible. */
        if (layer.ink) {
            const strength = Math.max(0, Math.min(1, Number(layer.ink)));
            // The drawn width in map pixels, which is the space these blurs
            // are measured in.
            const drawn = (Number(layer.w) || 8) / 100 * (map.width || 2000);
            const near = (drawn * 0.008 * strength).toFixed(2);
            const far = (drawn * 0.02 * strength).toFixed(2);
            filters.push(`drop-shadow(0 0 ${near}px rgba(58, 38, 22, ${(0.7 * strength).toFixed(2)}))`);
            filters.push(`drop-shadow(0 0 ${far}px rgba(58, 38, 22, ${(0.35 * strength).toFixed(2)}))`);
        }
        el.style.filter = filters.join(" ");
    }

    /* Whether a trail should be drawn at all.

       A trail is hidden by its own flag, and ALSO by either room it runs
       between being hidden — which is the whole point of hiding a room. A
       room taken off the map that left its footprints behind would leave a
       trail walking to a place that is not there, which is worse than
       either showing the room or showing nothing: it says there is
       something here and refuses to say what.

       The editor is the exception. It draws everything, because a hidden
       room is exactly the thing somebody needs to find in order to unhide
       it, and a trail nobody can see is a trail nobody can repoint. */
    function trailHidden(path) {
        if (options.revealHidden) return false;
        if (path.hidden) return true;
        const ends = [path.from, path.to].filter(Boolean);
        return ends.some(id => {
            const room = rooms.find(r => r.id === id);
            return room && room.hidden;
        });
    }

    /* Lays one trail's worth of footprints.

       Three things decide how they look, and all three come from the trail
       itself rather than from a global setting:

       HOW BIG. A short hop between a hall and its common room gets small
       prints and a long walk across the castle gets large ones — which is
       what the original drawing does, and the reason it never looks like
       clip art stamped along a line. Measured from the trail's own length.

       HOW FAR APART. From the size, not set separately: prints are spaced a
       little over their own length, so they read as a stride whatever size
       they are, and never pile into each other on a short trail.

       WHICH ONE. Dealt from the bank cut out of the original map — left foot
       from the left sprites, right from the right, and which of the six
       chosen by a number derived from the trail's id and the step. Derived
       rather than random so a redraw lays down the same walk: prints that
       reshuffled every time the map was panned would shimmer. */
    /* An invisible line along the whole trail, for the editor to catch
       clicks on.

       Two things made a trail almost impossible to select before this, and
       neither of them was the size of the target in the drawing.

       A footprint trail has no line at all — it is a row of separate prints
       with gaps between them, and only the prints could be hit. And a pen
       stroke, though it IS a line, is drawn in MAP units, so its clickable
       width shrank with the zoom: measured at the zoom this editor opens
       on, the whole target was 4.6 screen pixels wide. That is why "click a
       trail to select it, then drag its points" read as broken — the first
       step failed, so the handles never appeared to be dragged.

       vector-effect: non-scaling-stroke is what fixes it properly. The
       stroke is laid in map coordinates like everything else, but its WIDTH
       is taken in screen pixels, so the band stays the same easy size to
       hit whether the whole castle is on screen or two rooms are.

       Editor only. On the page a trail is not something you click, and an
       invisible band over every one of them would sit between the reader
       and the room names underneath. */
    function drawHitLine(group, path) {
        if (!options.trailHitLines) return;
        const samples = sampleCurve(path.points, 16);
        if (samples.length < 2) return;
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", "wiz-trail-hit");
        svg.setAttribute("viewBox", `0 0 ${map.width} ${map.height}`);
        svg.setAttribute("preserveAspectRatio", "none");
        const line = document.createElementNS(SVG_NS, "polyline");
        line.setAttribute("points", samples
            .map(([x, y]) => `${(x / 100) * map.width},${(y / 100) * map.height}`).join(" "));
        svg.appendChild(line);
        group.appendChild(svg);
    }

    function layTrail(group, path, boxes) {
        const points = path.points;
        const aspect = map.height / map.width;
        let length = 0;
        for (let i = 1; i < points.length; i++) {
            length += Math.hypot(points[i][0] - points[i - 1][0], (points[i][1] - points[i - 1][1]) * aspect);
        }

        /* Walked, or ruled.

           A route between two junctions gets footprints; a door off a
           junction into the room at the end of it gets a single pen stroke.
           Which is which is decided by the rooms, not by the distance — see
           linkStyle in tools/build-hogwarts.js — and written onto the record,
           so the editor can overrule it for any one connection.

           The length test is only the fallback, for a trail drawn by hand in
           the editor that has never been given a style: below about six per
           cent of the sheet there is no room for enough prints to read as a
           walk anyway, so a short one becomes a stroke either way. */
        const gap = gapPad(gapFor(path));

        // Laid first so it sits UNDER the drawing, and so a footprint trail
        // has something to be clicked on between its prints.
        drawHitLine(group, path);

        const style = path.style || (length < ARC_UNDER ? "line" : "walk");
        if (style === "line") return drawArc(group, path, boxes, length, gap);
        // An arrow is drawn instead of walked, and the two directions differ
        // only in which end the head lands on.
        if (style === "arrow" || style === "arrow-there") return drawArrow(group, path, boxes, length, gap, false);
        if (style === "arrow-back") return drawArrow(group, path, boxes, length, gap, true);

        // Between a little over half size and full size, reached by about a
        // third of the way across the sheet.
        const fromLength = Math.max(0.55, Math.min(1, 0.5 + length / 34));
        const size = (Number(path.size) || Number(map.footprintSize) || 1) * fromLength;

        const bank = Array.isArray(map.footprints) ? map.footprints : [];
        const feet = {
            left: bank.filter(s => s.side === "left"),
            right: bank.filter(s => s.side === "right")
        };
        // What one print measures on the sheet, so the spacing and the
        // stride can both be expressed in terms of it.
        const printHeight = (bank.length ? bank[0].scale : (41 / map.width * 100)) * size;
        const spacing = Number(path.spacing) || printHeight * 1.35;
        const stride = printHeight * 0.42;

        // Half a print, in each direction, as a percentage of the dimension
        // that direction is measured in. A print is taller than it is wide,
        // and turns as the trail turns, so the longer side is used for both.
        // Half a print clear of the writing, PLUS whatever clearance this
        // trail asks for on top — the print is a shape with width, so it
        // has to keep its own half out of the way before the gap counts.
        const pad = {
            x: printHeight / 2 + gap.x,
            y: printHeight / 2 * (map.width / map.height) + gap.y
        };

        /* Which of the three walks this is. "walk" is somebody's own
           wandering — alternating feet, laid from the first room to the
           second. The other two are a marching line, all one foot, and they
           differ only in which way they march. */
        const marching = style === "walk-there" || style === "walk-back";
        for (const print of footprintsAlong(points, spacing, stride, boxes, pad,
            { uniform: marching, backwards: style === "walk-back" })) {
            const el = document.createElement("span");
            el.className = "wiz-print";
            el.style.left = print.x + "%";
            el.style.top = print.y + "%";

            const choices = feet[print.foot];
            const chosen = choices && choices.length
                ? choices[deal(path.id, print.step) % choices.length]
                : null;
            if (chosen) {
                el.style.backgroundImage = `url("${chosen.src}")`;
                el.style.width = (chosen.width / chosen.height) * printHeight / 100 * map.width + "px";
                el.style.height = printHeight / 100 * map.width + "px";
            } else if (map.footprint) {
                el.style.backgroundImage = `url("${map.footprint}")`;
            }
            /* The sprite is drawn pointing up, so the rotation is the walk's
               angle plus a right angle. Kept in the transform rather than as
               a custom property because these are the most numerous elements
               on the page by an order of magnitude, and one the browser can
               read straight off the style attribute is one less thing to
               resolve. */
            el.style.transform = `translate(-50%, -50%) rotate(${print.angle + 90}deg)`;
            group.appendChild(el);
        }
    }

    /* Under this length — as a percentage of the sheet's width — a
       connection is drawn as a stroke rather than walked. Set by what a
       stride costs: a footprint is about 0.75% across and they are laid a
       third again apart, so below about six per cent there is not room for
       enough of them to read as a walk. */
    const ARC_UNDER = 6;

    const SVG_NS = "http://www.w3.org/2000/svg";

    /* Drawn as an arrow, and therefore a route you can only take one way.

       The arrow is not decoration on top of an ordinary trail — it is the
       statement that this is one-way, and the map has to mean it everywhere,
       not just where it is drawn. What that changes is the "Leads to" list
       on a room's sheet: the room the arrow points AT does not lead back
       along it, so it must not offer it as a way out. See wizard.js.

       Exported rather than kept here because the sheet is drawn by
       js/wizard.js and this is the one place that knows what a style means. */
    const ONE_WAY_STYLES = { "arrow": 1, "arrow-there": 1, "arrow-back": 1 };

    // Which room a one-way trail may be followed FROM, or null when it can
    // be taken either way. An "arrow-back" runs the other way round, so its
    // origin is the trail's `to` end.
    function walkableFrom(path) {
        if (!path || !ONE_WAY_STYLES[path.style]) return null;
        return path.style === "arrow-back" ? path.to : path.from;
    }

    /* A pen line from one name to the next, drawn to look drawn.

       Three things do that, and all three matter. It TAPERS — thick through
       the middle, coming to nothing at both ends — which is what a real
       stroke does as the pen is set down and lifted, and is why this is a
       filled shape rather than a stroked line of even width. It WAVERS,
       by a few pixels along its length, off the trail's id so the same line
       wavers the same way every time. And it STOPS SHORT of the writing at
       both ends, so it reaches toward each name without ever touching it.

       Drawn as one <svg> per trail sized to the whole map, so the geometry
       inside is in map pixels and needs no conversion — and so the trail
       still hides, fades and highlights as a single element like any
       other. */
    /* The trail as a run of map-pixel points, cut back at each end until it
       is clear of the writing there.

       Shared by the pen stroke and the arrow, because both want the same
       thing: a line that reaches toward each name without striking through
       it. Null when there is nothing honest left — the two names are
       touching, and any line between them would be drawn across one. */
    function trimmedLine(path, boxes, gap, steps) {
        const samples = sampleCurve(path.points, steps || 24);
        if (samples.length < 2) return null;

        // In map pixels, which is what the path data is written in.
        const pts = samples.map(([x, y]) => [x / 100 * map.width, y / 100 * map.height]);

        // Grown by this trail's own clearance before being converted, so the
        // line stops the asked-for distance short of the writing.
        const g = gap || gapPad(gapFor(path));
        const pixelBoxes = (boxes || []).map(b => ({
            x0: (b.x0 - g.x) / 100 * map.width, x1: (b.x1 + g.x) / 100 * map.width,
            y0: (b.y0 - g.y) / 100 * map.height, y1: (b.y1 + g.y) / 100 * map.height
        }));
        const inside = p => pixelBoxes.some(b => p[0] > b.x0 && p[0] < b.x1 && p[1] > b.y0 && p[1] < b.y1);
        let head = 0;
        let tail = pts.length - 1;
        while (head < tail && inside(pts[head])) head++;
        while (tail > head && inside(pts[tail])) tail--;
        const line = pts.slice(head, tail + 1);
        return line.length < 3 ? null : line;
    }

    function drawArc(group, path, boxes, length, gap) {
        const line = trimmedLine(path, boxes, gap);
        if (!line) return;

        // How heavy the stroke is. Thinner for a shorter line, the way a
        // short pen mark is, and thinner again for a secret way.
        const weight = (map.width / 1500) * (0.6 + Math.min(1, length / ARC_UNDER) * 0.5)
            * (path.secret ? 0.72 : 1);

        const left = [];
        const right = [];
        for (let i = 0; i < line.length; i++) {
            const t = i / (line.length - 1);
            const prev = line[Math.max(0, i - 1)];
            const next = line[Math.min(line.length - 1, i + 1)];
            const dx = next[0] - prev[0], dy = next[1] - prev[1];
            const len = Math.hypot(dx, dy) || 1;
            // Full in the middle, nothing at the ends. The power keeps it
            // broad for most of its length rather than a thin spindle.
            const taper = Math.pow(Math.sin(Math.PI * t), 0.45);
            const half = weight * taper;
            // The waver, along the line rather than across it, so it reads
            // as an unsteady hand and not as a wobbly outline.
            const drift = (wave(path.id, i) - 0.5) * weight * 0.9;
            const nx = -dy / len, ny = dx / len;
            const cx = line[i][0] + nx * drift;
            const cy = line[i][1] + ny * drift;
            left.push([cx + nx * half, cy + ny * half]);
            right.push([cx - nx * half, cy - ny * half]);
        }

        const d = "M " + left.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L ")
            + " L " + right.reverse().map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L ") + " Z";

        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", "wiz-arc"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");   // decoration (20 Nov 2026, the scan)
        svg.setAttribute("viewBox", `0 0 ${map.width} ${map.height}`);
        svg.setAttribute("preserveAspectRatio", "none");
        const shape = document.createElementNS(SVG_NS, "path");
        shape.setAttribute("d", d);
        svg.appendChild(shape);
        group.appendChild(svg);
    }

    /* A slim arrow, the way an old map draws a route you can only take one
       way.

       Deliberately NOT the pen stroke with a head stuck on the end. The
       stroke is a drawn mark — it tapers to nothing at both ends and wavers
       as it goes, which is what makes it read as ink. An arrow is a
       different thing: it is a statement about direction, and it has to be
       even along its length and sharp at its point or it does not read as
       one. So it is a thin line of constant weight with a plain open head,
       and no waver at all.

       The head sits at the END the route leads TO, which is the whole
       meaning of the mark — see ONE_WAY_STYLES for what that implies about
       the rooms it joins. */
    function drawArrow(group, path, boxes, length, gap, backwards) {
        let line = trimmedLine(path, boxes, gap, 20);
        if (!line) return;
        // Drawn from origin to destination, so the head lands on the right
        // end. Reversing the points is the whole of the difference between
        // the two directions.
        if (backwards) line = line.slice().reverse();

        const weight = (map.width / 2600) * (path.secret ? 0.75 : 1);
        const tip = line[line.length - 1];
        const prev = line[Math.max(0, line.length - 3)];
        const dx = tip[0] - prev[0], dy = tip[1] - prev[1];
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;

        /* The head, sized off the line's own weight so the two stay in
           proportion at any sheet size, and held between sensible limits so
           a very short hop still gets a head you can see and a long run
           across the castle does not get a spearhead. */
        const head = Math.min(Math.max(weight * 7, map.width / 320), map.width / 150);
        const spread = head * 0.42;
        // The shaft stops short of the point, so the head is a clean V
        // rather than a triangle with a line pushed through it.
        const stopX = tip[0] - ux * head * 0.55, stopY = tip[1] - uy * head * 0.55;
        const shaft = line.slice(0, -1).concat([[stopX, stopY]]);

        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", "wiz-arc wiz-arrow"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");   // decoration (20 Nov 2026, the scan)
        svg.setAttribute("viewBox", `0 0 ${map.width} ${map.height}`);
        svg.setAttribute("preserveAspectRatio", "none");

        const stem = document.createElementNS(SVG_NS, "polyline");
        stem.setAttribute("points", shaft.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "));
        stem.setAttribute("class", "wiz-arrow-stem");
        stem.setAttribute("stroke-width", weight.toFixed(2));
        svg.appendChild(stem);

        // An open V, not a filled triangle: a filled head at this size reads
        // as a blob, and the drawing this is meant to sit beside is all thin
        // pen lines.
        const barbX = ux * head, barbY = uy * head;
        const perpX = -uy * spread, perpY = ux * spread;
        const barbs = document.createElementNS(SVG_NS, "polyline");
        barbs.setAttribute("points", [
            `${(tip[0] - barbX + perpX).toFixed(1)},${(tip[1] - barbY + perpY).toFixed(1)}`,
            `${tip[0].toFixed(1)},${tip[1].toFixed(1)}`,
            `${(tip[0] - barbX - perpX).toFixed(1)},${(tip[1] - barbY - perpY).toFixed(1)}`
        ].join(" "));
        barbs.setAttribute("class", "wiz-arrow-head");
        barbs.setAttribute("stroke-width", weight.toFixed(2));
        svg.appendChild(barbs);

        group.appendChild(svg);
    }

    /* A smooth-ish wander between 0 and 1 along a line, settled by id.

       Two hashed values a step apart, blended — enough to make the stroke
       drift rather than jitter, which is the difference between a pen line
       and a saw edge. */
    function wave(id, i) {
        const step = i / 5;
        const a = deal(id, Math.floor(step)) / 997;
        const b = deal(id, Math.floor(step) + 1) / 997;
        const t = step - Math.floor(step);
        return a + (b - a) * (t * t * (3 - 2 * t));
    }

    // A small settled number from a trail's id and which step this is. Not
    // random: the same walk has to come back the same way on every redraw.
    function deal(id, step) {
        let h = 2166136261;
        const key = String(id) + ":" + step;
        for (let i = 0; i < key.length; i++) {
            h ^= key.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0) % 997;
    }

    function drawTrails() {
        trailsEl.innerHTML = "";
        pathEls.clear();
        // Worked out once for the whole map rather than per trail: every
        // trail is checked against every label, and there are ninety of each.
        const boxes = labelBoxes();
        for (const path of paths) {
            if (trailHidden(path)) continue;
            const points = Array.isArray(path.points) ? path.points : [];
            const group = document.createElement("div");
            group.className = "wiz-trail";
            if (path.secret) group.classList.add("is-secret");
            if (path.hidden) group.classList.add("is-hidden-trail");
            group.dataset.kind = "path";
            group.dataset.id = path.id;
            if (points.length >= 2) layTrail(group, path, boxes);
            trailsEl.appendChild(group);
            pathEls.set(path.id, group);
            banded.push({ el: group, item: path });
        }
    }

    /* ---------- the numbered rooms ----------

       The connection spreadsheet numbers its repeats — "Grand Staircase
       (1)", "3rd Floor Corridor (2)" — because a spreadsheet has to be able
       to name a row, and seven identically-named corridors would otherwise
       be seven rows nobody could tell apart.

       That number is bookkeeping, not part of the room. Nobody standing in
       the castle was ever in corridor number two, and the original drawing
       letters none of them. So the editor keeps it, where telling one row
       from another is the whole job, and the public map drops it.

       Only a bare number in trailing brackets. "Hagrid's Hut (Inside)" and
       "Hidden Passage (Secret) (Maze)" are describing the room rather than
       counting it, and both survive this untouched. */
    const NUMBER_SUFFIX = /\s*\(\d+\)\s*$/;

    function roomName(room) {
        const name = String((room && room.name) || "");
        return options.showRoomNumbers === false ? name.replace(NUMBER_SUFFIX, "") : name;
    }

    // The name as a reader should see it. The note is what tells three Grand
    // Staircases apart, so it belongs anywhere they might appear together — a
    // search result, a list of exits — and nowhere they cannot, like the map.
    function fullName(room) {
        const name = roomName(room);
        return room.note ? `${name} (${room.note})` : name;
    }

    function drawRooms() {
        roomsEl.innerHTML = "";
        roomEls.clear();
        for (const room of rooms) {
            if (room.hidden && !options.revealHidden) continue;
            const el = document.createElement(options.roomsAreButtons === false ? "div" : "button");
            if (el.tagName === "BUTTON") el.type = "button";
            el.className = "wiz-room";
            el.dataset.kind = "room";
            el.dataset.id = room.id;
            if (room.status) el.dataset.status = room.status;
            if (room.hidden) el.classList.add("is-hidden-room");
            el.style.left = room.x + "%";
            el.style.top = room.y + "%";
            el.style.setProperty("--room-scale", room.size || 1);
            el.style.setProperty("--room-turn", (room.rotation || 0) + "deg");
            el.setAttribute("aria-label", fullName(room));

            /* The cut-out from the original drawing where there is one, and
               the name set in type where there is not. Both, in fact: the
               text sits behind the picture as the accessible name and the
               thing that is searched, and shows through on its own if the
               image ever fails to load. A room added in the editor after the
               map was drawn has no cut-out and is simply the second case. */
            if (room.labelImage) {
                const img = document.createElement("img");
                img.className = "wiz-room-ink";
                img.src = room.labelImage;
                img.alt = "";
                img.setAttribute("aria-hidden", "true");
                el.appendChild(img);
                el.classList.add("has-ink");
            }
            const text = document.createElement("span");
            text.className = "wiz-room-name";
            text.textContent = roomName(room);
            el.appendChild(text);

            roomsEl.appendChild(el);
            roomEls.set(room.id, el);
            banded.push({ el, item: room });
        }
    }

    /* render({ layers: false }) redraws the rooms and trails and leaves the
       pictures (30 Nov 2026, the /wizard scan): every render threw away and
       re-made all ten layer pictures, the paper and the detail sheet, which
       then had to be decoded again, and an unlock, which adds rooms and
       trails only, did that each time. On an iPhone the decoded pictures are
       most of the memory the page has. The first render, and the editor's,
       draw everything. */
    let layersDrawn = false;
    function render({ layers = true } = {}) {
        banded = [];
        // Everything below is about to be rebuilt, so whatever the bands were
        // last worked out for describes elements that will not exist.
        bandedAtZoom = null;
        canvas.style.width = map.width + "px";
        canvas.style.height = map.height + "px";
        // The frame takes the map's shape rather than a guessed one, so the
        // opening view is the map rather than the map with a band of empty
        // parchment above and below it. See .wiz-stage in css/wizard.css.
        stage.style.setProperty("--wiz-aspect", `${map.width} / ${map.height}`);
        // The background is drawn by drawLayers now, inside the same sheet
        // as the pictures — see the note there about blending.
        if (layers || !layersDrawn) { drawLayers(); layersDrawn = true; }
        /* The room the keyboard was on, found again once it is redrawn (30
           Oct 2026). drawRooms replaces every name, so a render under a
           focused one (a code typed at the map while a room had focus, which
           re-renders to add the passage, or the late pass for the fonts
           below) dropped focus on <body>: the arrow keys stopped panning and
           the next Tab began again at the site bar. */
        const had = document.activeElement;
        const hadRoom = had && roomsEl.contains(had) && had.closest(".wiz-room");
        const focusedId = hadRoom ? hadRoom.dataset.id : null;
        // Rooms before trails, and it matters: the trails step around the
        // names, and to do that they have to measure them. See labelBoxes.
        drawRooms();
        drawTrails();
        fit = computeFit();
        applyTransform();
        if (focusedId && document.activeElement !== had) {
            const again = roomEls.get(focusedId);
            // Without scrolling: see returnFocusFromSheet in js/wizard.js.
            try { (again || stage).focus({ preventScroll: true }); } catch (e) { /* nothing to hand it to */ }
        }

        /* And once more when the handwriting arrives.

           The names are lettered in Caveat, which is fetched. Measure a
           label before it lands and you measure it in the fallback serif,
           which is narrower — so the boxes the trails step around come out
           too small, and prints land on the ends of the longer names. It is
           a real effect and not a small one: measured early, eighty-eight
           prints touched a name; measured late, none do.

           Guarded so this happens once. document.fonts.ready resolves
           immediately on a warm cache, in which case the second pass is
           nearly free and changes nothing.

           Not in the middle of a reveal (26 Oct 2026). A render rebuilds
           every print and name, so one landing while a passage was walking
           wiped its staggered delays and the rest popped in at once — the
           same pop-in js/wizard.js queues a second answer to avoid. The page
           says how long it has left (options.busyFor, in ms) and the pass
           waits for it. */
        /* Only when the handwriting is not in yet (30 Nov 2026): the pass
           ran on every load, a warm one included, and a whole second render
           is not "nearly free" on a phone. And without the pictures, which
           the font does not touch. */
        let fontIn = false;
        try { fontIn = !!(document.fonts && document.fonts.check && document.fonts.check("22px Caveat")); } catch (e) { fontIn = false; }
        if (!refitForFonts && document.fonts && document.fonts.ready) {
            refitForFonts = true;
            if (!fontIn) {
                const whenIdle = () => {
                    const left = options.busyFor ? Number(options.busyFor()) || 0 : 0;
                    if (left > 0) setTimeout(whenIdle, left);
                    else render({ layers: false });
                };
                document.fonts.ready.then(whenIdle);
            }
        }
    }

    let refitForFonts = false;

    // ---------- panning and zooming ----------

    let dragging = false;
    let dragMoved = false;
    let lastX = 0;
    let lastY = 0;
    /* Where the press began, kept apart from lastX/lastY. The slop test has
       to measure the whole gesture, not the last frame of it: compared
       against the previous position, a slow drag never moves more than a
       pixel or two at a time and reads as a click no matter how far it
       goes. */
    let startX = 0;
    let startY = 0;
    // Live pointers, so a second finger turns a drag into a pinch without
    // either gesture needing to know about the other.
    const pointers = new Map();
    let pinchStart = 0;
    let pinchZoom = 1;
    // Where the pinch's midpoint was on the last move — see pointermove.
    let pinchMidX = 0;
    let pinchMidY = 0;

    function pinchSpread() {
        const [a, b] = [...pointers.values()];
        return Math.hypot(b.x - a.x, b.y - a.y);
    }

    function pinchMiddle() {
        const [a, b] = [...pointers.values()];
        return [(a.x + b.x) / 2, (a.y + b.y) / 2];
    }

    stage.addEventListener("pointerdown", e => {
        /* The map's own chrome. Neither pans the map nor is any business of
           the editor's, so this returns before anything else happens. */
        if (e.target.closest(".wiz-controls, .wiz-search")) return;

        /* The editor gets first refusal on every other press, INCLUDING one
           on a trail's control point.

           `.wiz-handle` used to be in the list above, and that single word
           was why dragging a control point did nothing at all. The intent
           was right — a press on a handle must never pan the map — but
           returning here happens BEFORE options.onPointerDown is called, so
           the editor was never told the press had happened and its drag
           never started. Every other fix for "the nodes don't work" was
           downstream of this one: the handles were the right size, in the
           right place, and on top, and the press still went nowhere.

           So the guard moves BELOW the handover instead. The editor claims
           the press by returning false; if there is no editor, the press on
           a handle still stops here and still does not pan the map. */
        if (options.onPointerDown && options.onPointerDown(e) === false) return;
        if (e.target.closest(".wiz-handle")) return;
        if (!panEnabled) return;
        /* The main button only, for a mouse (30 Nov 2026, the /wizard scan): a
           right-drag panned the map and then opened the context menu on
           release, and a middle press panned alongside the browser's own
           autoscroll. */
        if (e.pointerType === "mouse" && e.button !== 0) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        /* Two fingers or MORE (30 Sept 2026). A third finger used to fall
           through to the one-finger case below and start a drag from where
           it landed, so every move of the other two panned the map by their
           distance from it — a lurch across the castle — and the click the
           gesture ended with opened whatever room was underneath. More than
           two is held still; lifting back to two picks the pinch up afresh
           (see endPointer). */
        if (pointers.size >= 2) {
            if (pointers.size === 2) {
                pinchStart = pinchSpread();
                pinchZoom = wantZoom;
                [pinchMidX, pinchMidY] = pinchMiddle();
            }
            dragging = false;
            /* A pinch is a gesture, not a press, so the click it ends with
               is not a click on whatever happened to be under a finger.
               Without this, pinching to read a corner of the castle opened
               the room sheet of the label you pinched over — see the
               roomsEl click handler, which tests exactly this flag. */
            dragMoved = true;
            return;
        }
        dragging = true;
        dragMoved = false;
        startX = lastX = e.clientX;
        startY = lastY = e.clientY;
        /* Deliberately NOT capturing the pointer here, and not marking the
           stage as dragging either. Capture retargets the click that ends
           the gesture to the capturing element, so a stage that grabs the
           pointer on every press never lets a click reach the room label
           underneath it — the map pans perfectly and nothing on it can be
           opened. Both happen in pointermove instead, once this is known to
           be a drag rather than a click. */
    });

    stage.addEventListener("pointermove", e => {
        if (!pointers.has(e.pointerId)) return;
        /* A mouse that moves with no button down has let go somewhere this
           never heard about (26 Oct 2026): a context menu that opens on the
           press (macOS) swallows the release, and so can a switch of window
           mid-drag. The drag was left running, and the map then followed the
           bare cursor about until the next click. Ended here as the release
           would have ended it. */
        if (e.pointerType === "mouse" && e.buttons === 0) { endPointer(e); return; }
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (pointers.size === 2 && pinchStart) {
            const [mx, my] = pinchMiddle();
            /* The pinch moves the map as well as zooming it (30 Sept 2026).
               Zooming about the midpoint alone kept whatever was under the
               fingers under the fingers' CURRENT middle — so two fingers
               sliding across the screen zoomed in place and the map stayed
               put, which is not what a map under two fingers does anywhere
               else. The midpoint's travel since the last move is applied as
               a pan first, then the zoom is taken about where the midpoint
               is now: the spot you pinched follows your fingers and grows
               under them. Settled in between, because zoomTo works from the
               view's target and the pan has just moved the view. */
            panX += mx - pinchMidX;
            panY += my - pinchMidY;
            pinchMidX = mx;
            pinchMidY = my;
            settle();
            const zoomWas = zoom;
            // Fingers, like a drag: the map tracks the pinch itself rather
            // than easing after it.
            zoomTo(pinchZoom * (pinchSpread() / pinchStart), mx, my, { smooth: false });
            // zoomTo does nothing when the zoom has not changed — held at a
            // limit, or fingers moving in parallel — and the pan still has
            // to be drawn.
            if (zoom === zoomWas) applyTransform();
            return;
        }
        if (!dragging) return;
        // A few pixels of slop, so a click with an unsteady hand is still a
        // click and not a one-pixel drag that swallows it. Crossing that line
        // is also the moment this becomes a drag, and the moment the stage
        // takes the pointer — see the note in pointerdown for why it cannot
        // take it any earlier.
        if (!dragMoved && (Math.abs(e.clientX - startX) > 3 || Math.abs(e.clientY - startY) > 3)) {
            dragMoved = true;
            /* Guarded, because this is the one line in the drag that can
               throw. Safari rejects setPointerCapture for a pointer it no
               longer considers active — which happens the moment the
               browser has decided the gesture is its own — and an
               exception here aborts the handler BEFORE the pan below it.
               The capture is an improvement to the drag, not a
               precondition for it, so losing it must not cost the frame. */
            try { stage.setPointerCapture(e.pointerId); } catch (err) { /* not ours to capture */ }
            stage.classList.add("is-dragging");
        }
        // A drag is the hand, not a request: it moves the view directly and
        // cancels any glide still running, which would otherwise haul the map
        // back to wherever the last zoom was heading.
        panX += e.clientX - lastX;
        panY += e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        settle();
        applyTransform();
    });

    function endPointer(e) {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinchStart = 0;
        /* Down to two from more: a pinch again, seeded from the two fingers
           that are left rather than from whichever pair began it. */
        if (pointers.size === 2) {
            pinchStart = pinchSpread();
            pinchZoom = wantZoom;
            [pinchMidX, pinchMidY] = pinchMiddle();
        }
        /* One finger lifted out of a pinch, and one still down. That finger
           is a drag now — it was not before, because the pinch turned
           dragging off — so it is handed the gesture rather than being
           ignored until it too is lifted. Re-seeded from where it actually
           IS, not from where the pinch began, or the map would jump by
           however far the fingers had travelled while pinching. */
        if (pointers.size === 1 && !dragging) {
            const [only] = [...pointers.values()];
            dragging = true;
            startX = lastX = only.x;
            startY = lastY = only.y;
        }
        if (pointers.size === 0) {
            dragging = false;
            stage.classList.remove("is-dragging");
            // Cleared on the next frame, not here: the click event this drag
            // ends with has not been dispatched yet, and clearing it now is
            // the same as never having tracked it.
            requestAnimationFrame(() => { dragMoved = false; });
        }
    }
    stage.addEventListener("pointerup", endPointer);
    stage.addEventListener("pointercancel", endPointer);

    /* ---------- keeping the gesture ----------

       Everything above is written in pointer events, which is the right way
       to write it and is enough on a desktop. On a phone it is not enough on
       its own, because a browser will happily decide that a touch it has
       already reported to us is really its own — a scroll, or a pinch of the
       whole page — and the moment it does, it fires pointercancel and the
       drag ends. One finger moved the map three pixels and stopped; two
       fingers zoomed the entire page instead of the map. That is what
       "doesn't work on mobile" was.

       `touch-action: none` on the stage (css/wizard.css) is the standards
       answer and handles the one-finger case in every engine that honours
       it. The two-finger case it does not touch: pinch-to-zoom of the
       VISUAL VIEWPORT is not a touch-action behaviour at all, and Safari
       reports it through its own non-standard gesture events, which have to
       be refused by name.

       So both are said explicitly, and both listeners are non-passive
       because a passive listener is one whose preventDefault is ignored:

         - touchmove, refused only once a gesture of ours is actually
           running. Refusing every touchmove on the stage would also refuse
           the page scroll that begins on it, and the map is most of a phone
           screen — that would strand a reader who simply wants to get past
           it to the footer;
         - gesturestart and gesturechange, refused outright. These fire
           only on Safari and only for a two-finger pinch, and over the map
           a pinch always means the map.

       The taps are deliberately left alone: preventDefault on touchstart
       would stop the browser synthesising the click that opens a room, so
       the map would pan beautifully and nothing on it could be opened. */
    stage.addEventListener("touchmove", e => {
        if (pointers.size || dragging) e.preventDefault();
    }, { passive: false });

    const refuseGesture = e => e.preventDefault();
    stage.addEventListener("gesturestart", refuseGesture, { passive: false });
    stage.addEventListener("gesturechange", refuseGesture, { passive: false });
    stage.addEventListener("gestureend", refuseGesture, { passive: false });

    /* A wheel zooms, as before; sideways scrolling pans, and a trackpad pinch
       (ctrl+wheel, in small steps) zooms at a usable speed (30 Nov 2026, the
       /wizard scan). Telling a trackpad scroll from a wheel by its deltas is
       a guess that misreads some mice, so a vertical scroll stays a zoom. A
       ctrl+wheel from a mouse is a notch of 100 or so, held to the same jump
       as an ordinary notch. A page step (deltaMode 2) is a frame height. */
    stage.addEventListener("wheel", e => {
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? (stageSize().h || 600) : 1;
        const dy = e.deltaY * unit, dx = e.deltaX * unit;
        if (e.ctrlKey) { zoomBy(Math.exp(-Math.max(-60, Math.min(60, dy)) / 100), e.clientX, e.clientY); return; }
        if (Math.abs(dx) > Math.abs(dy)) { glideTo(wantZoom, wantPanX - dx, wantPanY); return; }
        zoomBy(Math.exp(-dy / 400), e.clientX, e.clientY);
    }, { passive: false });

    /* Not on the map's own controls (30 Nov 2026): a quick double press of
       - or + was two presses AND a 1.8x zoom towards the button's corner.
       And the editor may claim a double click (on a trail, a picture or a
       bend) by returning false, as it claims a press. */
    stage.addEventListener("dblclick", e => {
        if (e.target.closest(".wiz-room, .wiz-controls, .wiz-search, .wiz-reveal, .wiz-whisper, .wiz-tooltip, .wiz-status, .wiz-handle")) return;
        if (options.onDoubleClick && options.onDoubleClick(e) === false) return;
        zoomBy(1.8, e.clientX, e.clientY);
    });

    // Arrow keys pan, +/- zoom — but only while the map itself has focus, so
    // they still do the ordinary thing inside a text field.
    stage.addEventListener("keydown", e => {
        /* Not with Alt, Ctrl or Cmd held (4 Dec 2026, the bug scan): those are
           the browser's. Alt+Left on the map panned it and its preventDefault
           swallowed Back, and Ctrl+Plus zoomed the map and the page together. */
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const step = e.shiftKey ? 200 : 60;
        const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
        if (moves[e.key]) {
            e.preventDefault();
            glideTo(wantZoom, wantPanX + moves[e.key][0], wantPanY + moves[e.key][1]);
        } else if (e.key === "+" || e.key === "=") {
            zoomBy(1.4);
        } else if ((e.key === "-" || e.key === "_") && !(options.typing && options.typing())) {
            // Not while a code is being typed over the map, which can have a
            // hyphen in it (5 Oct 2026, the bug scan: each one zoomed out).
            zoomBy(1 / 1.4);
        }
    });

    /* THE STAGE NEVER SCROLLS, AND TAB BRINGS ITS ROOM INTO VIEW (18 Nov
       2026, the bug scan). Tabbing to a room outside the frame let the
       browser scroll the overflow:hidden stage itself to show it — 234px
       across and 414px down at the opening view — which slid the map out
       from under its own pan and zoom arithmetic and carried the zoom
       buttons, which sit inside the stage, up into the middle of the map,
       where they stayed. The scroll is put straight back, and a room the
       keyboard lands on outside the frame is flown to instead, the way a
       search result is. Asked again after the scroll is undone, since the
       browser may scroll before focusin is heard. */
    /* Only for the keyboard (30 Nov 2026, the /wizard scan). Chrome, Edge and
       Firefox focus a button on the mouse press, so pressing on a room near
       the frame's edge started the map gliding under the cursor before the
       release, and the click landed on whatever had moved there: the sheet
       never opened. A focus that follows a press within half a second is
       the press's, and the room is left where it is. */
    let lastPress = -1e9;
    stage.addEventListener("pointerdown", () => { lastPress = performance.now(); }, true);
    function showFocusedRoom(e) {
        if (e && e.type === "focusin" && performance.now() - lastPress < 600) return;
        const el = document.activeElement && document.activeElement.closest
            ? document.activeElement.closest(".wiz-room") : null;
        if (!el || !roomsEl.contains(el)) return;
        const box = stage.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const pad = 24;
        if (r.left >= box.left + pad && r.right <= box.right - pad
            && r.top >= box.top + pad && r.bottom <= box.bottom - pad) return;
        const room = rooms.find(item => item.id === el.dataset.id);
        if (room) flyTo(room.x, room.y);
    }
    stage.addEventListener("scroll", () => {
        if (!stage.scrollLeft && !stage.scrollTop) return;
        stage.scrollLeft = 0;
        stage.scrollTop = 0;
        showFocusedRoom();
    });
    stage.addEventListener("focusin", showFocusedRoom);

    /* A resize keeps the middle the reader was looking at, not the pan.

       ONE ROUTINE, two ways in (30 Nov 2026, the /wizard scan): the window
       resizing, and the stage changing size on its own, which it does on a
       phone when the header above it settles (the frame is sized by CSS
       since 1 Dec 2026) and which only a render used to notice.

       THE MIDDLE IS TAKEN AT THE FIRST EVENT OF A BURST, from where the view
       is heading (a glide or a reveal walk may be running) and the stage
       size it was last drawn in: the frames that run during the debounce
       re-clamp against the new size and would otherwise move the middle by
       half the change. Applied once the burst has settled. */
    let resizeTimer = null;
    let resizeMid = null;
    function stageResized() {
        if (!resizeMid && drawnIn) {
            const scale = fit * wantZoom;
            if (scale > 0) {
                resizeMid = {
                    x: ((drawnIn.w / 2 - wantPanX) / scale) / map.width * 100,
                    y: ((drawnIn.h / 2 - wantPanY) / scale) / map.height * 100
                };
            }
        }
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            const mid = resizeMid;
            resizeMid = null;
            fit = computeFit();
            // Not smooth: a resize has already moved everything, and easing
            // into place afterwards reads as the map wobbling.
            if (mid && Number.isFinite(mid.x) && Number.isFinite(mid.y)) flyTo(mid.x, mid.y, null, { smooth: false });
            else applyTransform();
        }, 120);
    }
    if (typeof ResizeObserver === "function") {
        new ResizeObserver(entries => {
            const box = entries[entries.length - 1].contentRect;
            // The padding box, as stageSize measures it (the stage has a 2px border, no padding).
            const next = { w: stage.clientWidth, h: stage.clientHeight };
            // Against the size last drawn in when this is the first answer:
            // the stage can settle between the first render and it.
            const was = stageBox || drawnIn;
            stageBox = next;
            if (box && was && (Math.abs(was.w - next.w) > 0.5 || Math.abs(was.h - next.h) > 0.5)) stageResized();
        }).observe(stage);
    } else {
        window.addEventListener("resize", stageResized);
    }

    roomsEl.addEventListener("click", e => {
        const el = e.target.closest(".wiz-room");
        // A click that ended a drag is not a click on what was underneath.
        if (!el || dragMoved || !options.onRoomClick) return;
        options.onRoomClick(el.dataset.id, el, e);
    });

    if (options.onRoomHover) {
        let hovering = null;
        roomsEl.addEventListener("mouseover", e => {
            const el = e.target.closest(".wiz-room");
            if (!el || el.dataset.id === hovering) return;
            hovering = el.dataset.id;
            options.onRoomHover(el.dataset.id, el);
        });
        roomsEl.addEventListener("mouseout", e => {
            const el = e.target.closest(".wiz-room");
            if (el && !el.contains(e.relatedTarget)) {
                hovering = null;
                options.onRoomHover(null, null);
            }
        });
        stage.addEventListener("pointerdown", () => {
            hovering = null;
            options.onRoomHover(null, null);
        });
    }

    return {
        setData(payload) {
            map = { ...defaultMap(), ...(payload.map || {}) };
            rooms = payload.rooms || [];
            paths = payload.paths || [];
            layers = payload.layers || [];
            /* Kept, never drawn: only the editor's ?fresh=1 copy has any,
               and the one thing that asks is the GIF maker, which must leave
               out what a visitor's map does not have (30 Sept 2026). */
            reveals = payload.reveals || [];
        },

        /* Rooms and trails added to a map that is already on screen — which
           is what unlocking a secret passage does.

           Not setData: the public payload deliberately does not contain the
           locked records, so they arrive later and on their own, and
           replacing the whole map with a handful of them would empty the
           castle. Added in place instead, and the caller re-renders.

           Ids already present are skipped rather than duplicated. A visitor
           who unlocks the same secret twice — two tabs, or a stored code
           replayed on top of a fresh one — should get one Room of
           Requirement, not two drawn on top of each other. Returns how many
           were genuinely new, so the page can tell "you found something" from
           "you already had this". */
        addRecords(payload) {
            const seenRoom = new Set(rooms.map(r => r.id));
            const seenPath = new Set(paths.map(p => p.id));
            let added = 0;
            for (const room of (payload && payload.rooms) || []) {
                if (!room || !room.id || seenRoom.has(room.id)) continue;
                rooms.push(room);
                seenRoom.add(room.id);
                added++;
            }
            for (const path of (payload && payload.paths) || []) {
                if (!path || !path.id || seenPath.has(path.id)) continue;
                paths.push(path);
                seenPath.add(path.id);
                added++;
            }
            return added;
        },
        render,
        applyBands,
        applyTransform,
        zoomTo,
        zoomBy,
        flyTo,
        screenToPct,
        pctToStage,
        stageSize,
        /* Measures the frame again now and refits, for a page that has just
           changed what sits around the frame (1 Dec 2026: js/wizard.js, once
           its header is filled in and before it sets the opening view; the
           observer would only catch it a frame later, after the view had
           been placed for the old size). */
        measure() {
            stageBox = { w: stage.clientWidth, h: stage.clientHeight };
            fit = computeFit();
            applyTransform();
        },
        fullName,
        roomName,
        /* Re-lays one trail's footprints in place, without touching the rest
           of the map. The editor calls this on every frame of a drag, and
           rebuilding ninety trails and ninety-three names sixty times a
           second is the difference between a curve that follows the hand and
           one that stutters after it. Here rather than in the editor because
           how a trail is laid — the sizes, the stride, the sprites, staying
           off the writing — is the engine's business, and a second copy of
           it would be a second answer. */
        redrawTrail(path) {
            const group = pathEls.get(path.id);
            if (!group) return;
            group.innerHTML = "";
            if ((path.points || []).length >= 2) layTrail(group, path, labelBoxes());
        },

        /* Re-applies a picture's position, size and look to the element
           already on the map. The editor calls it on every change, so a
           slider moves the picture rather than waiting for a full redraw —
           and, more importantly, through the same function the page draws
           with, so the two cannot disagree about what "multiply at 60%"
           looks like. */
        redrawLayer(layer) {
            const el = layerEls.get(layer.id);
            if (!el) return;
            applyLayerVisual(el, layer);
            // A picture made wider may now be drawn bigger than its copy.
            const state = layerRes.get(el);
            if (state) { state.layer = layer; sizeLayer(el); }
        },
        getZoom: () => zoom,
        // Where a glide is heading, for anything that reports the zoom the
        // view will land on rather than the one it is passing through.
        getTargetZoom: () => wantZoom,
        /* For anything that has to reason about a zoom other than the
           current one — the GIF maker, which draws frames at zooms the map
           is not at. getFit is the scale the whole map is drawn at when the
           zoom is 1, which is what turns "this much of the map is in shot"
           into a zoom number. */
        getFit: () => fit,
        bandOpacityAt: (item, atZoom) => bandOpacity(item, atZoom),
        setZoom(next) { zoom = next; settle(); applyTransform(); },
        refit() { fit = computeFit(); settle(); applyTransform(); },

        /* The bounding box the rooms actually occupy, in map percentages.

           Not the same thing as the map's own 5400x4600, and that gap is the
           whole point: a handful of rooms sit a long way from everything
           else (Privet Drive and its hallway are off on their own), so the
           declared extent is far larger than the part anyone wants to look
           at. Fitting the declared extent shrank the castle to a smudge and
           spent about two fifths of the frame on blank parchment.

           Hidden rooms are left out — they are not on the map, so they have
           no business deciding how it is framed. */
        contentBounds() {
            const visible = rooms.filter(r => !r.hidden && r.x != null && r.y != null);
            if (!visible.length) return { x0: 0, y0: 0, x1: 100, y1: 100 };
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            for (const r of visible) {
                if (r.x < x0) x0 = r.x;
                if (r.x > x1) x1 = r.x;
                if (r.y < y0) y0 = r.y;
                if (r.y > y1) y1 = r.y;
            }
            // Room names are drawn centred on the point and run wider than
            // it, so the box is grown a little to keep the outermost labels
            // off the edge of the frame.
            const padX = 3, padY = 3;
            return {
                x0: Math.max(0, x0 - padX), y0: Math.max(0, y0 - padY),
                x1: Math.min(100, x1 + padX), y1: Math.min(100, y1 + padY)
            };
        },

        /* Frames those bounds: the zoom at which they just fill the stage,
           centred on their middle. This is what the "fit" control does now —
           the map as drawn, rather than the map as declared. */
        fitContent() {
            const b = this.contentBounds();
            const { w, h } = stageSize();
            if (!w || !h) return;
            const bw = (b.x1 - b.x0) / 100 * map.width * fit;
            const bh = (b.y1 - b.y0) / 100 * map.height * fit;
            if (bw <= 0 || bh <= 0) return;
            const want = Math.min(w / bw, h / bh);
            const lo = map.minZoom || 1, hi = map.maxZoom || 6;
            flyTo((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, Math.max(lo, Math.min(hi, want)));
        },
        getMap: () => map,
        getRooms: () => rooms,
        getPaths: () => paths,
        getLayers: () => layers,
        getReveals: () => reveals,
        elementFor(kind, id) {
            const store = kind === "room" ? roomEls : kind === "path" ? pathEls : layerEls;
            return store.get(id) || null;
        },
        // The editor turns this off while a drag means something other than
        // panning the map.
        setPanEnabled(on) { panEnabled = on; },
        wasDrag: () => dragMoved,
        // Which room a one-way trail may be followed from, or null when it
        // runs both ways. See ONE_WAY_STYLES.
        walkableFrom
    };
};
