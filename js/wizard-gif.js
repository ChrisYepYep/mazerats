/* Makes a slow zooming GIF of the atlas, from inside the editor.

   You frame the shot the way you would frame it by hand — move the map to
   where the animation should begin and press "Set start", move it to where
   it should end and press "Set end" — and this walks between the two.

   ---------- how the frames are made ----------

   The obvious way is to photograph the page sixty times, and it cannot be
   done: the only route from live DOM to a canvas is an SVG foreignObject,
   and Chrome taints a canvas that has had one drawn onto it, so the pixels
   can never be read back. Tried, measured, dead end.

   So the map is redrawn onto a canvas from its own parts, which are all
   things a canvas can hold without tainting anything — checked, all four:
   the layer pictures are same-origin, the pen strokes are plain SVG, the
   paper's stains are the same feTurbulence the stylesheet generates, and
   the lettering is a font the page has already loaded.

   Each frame is drawn in its own right, at its own zoom, because the map
   does not look the same at every zoom: rooms and trails have an "appear
   at" of their own, and a GIF that cropped one still a hundred ways could
   only ever show one answer to that. The paper underneath never changes and
   never fades, so that IS drawn once and stamped — it is also the slowest
   part, being two big SVG filters.

   What keeps it quick is throwing work away rather than doing it faster:
   anything outside the frame is skipped before it is drawn, which at the
   close end of a zoom is most of sixteen hundred footprints.

   And it is the map as a VISITOR sees it, not as the editor does. The
   editor shows hidden rooms and out-of-band names as ghosts, because a
   record you cannot find is a record you cannot fix; none of that belongs
   in something being shared.

   Geometry comes from the live DOM rather than from the records, on
   purpose. The map's own renderer has already worked out where a name sits,
   how big it is, which way a footprint points and what a zoom band has
   faded — reading that back is one source of truth. Computing it again here
   would be a second renderer, and a second renderer is a thing that drifts. */
window.WizardGif = (function () {
    "use strict";

    // ---------- reading the live map ----------

    /* Everything below works in MAP pixels — the coordinate system the
       canvas element itself is laid out in, where offsetLeft and offsetWidth
       are already the numbers we want and the page's zoom is just a
       transform on top. */
    function mapSize(canvasEl) {
        return { w: canvasEl.offsetWidth, h: canvasEl.offsetHeight };
    }

    // The scale the map is currently drawn at, read off its transform.
    function liveScale(canvasEl) {
        const m = new DOMMatrixReadOnly(getComputedStyle(canvasEl).transform);
        return m.a || 1;
    }

    /* What the frame is looking at right now, as a rectangle in map pixels.
       This is what "Set start" and "Set end" each remember. */
    function currentShot(stageEl, canvasEl) {
        const scale = liveScale(canvasEl);
        const stage = stageEl.getBoundingClientRect();
        const canvas = canvasEl.getBoundingClientRect();
        return {
            cx: ((stage.left + stage.width / 2) - canvas.left) / scale,
            cy: ((stage.top + stage.height / 2) - canvas.top) / scale,
            w: stage.width / scale
        };
    }

    // ---------- drawing one element ----------

    /* Everything about an element that a frame needs and no frame changes.

       Read once and kept for the length of a recording, because it is the
       whole cost of one: a getComputedStyle is a style resolution, and the
       map has sixteen hundred footprints on it. Asking each of them fifty
       times what colour and shape it is took about a second per frame; the
       positions and sprites cannot change while a GIF is being made, so the
       answer is read once and reused.

       Outside a recording there is no cache and every read is live, which is
       what the preview and any one-off render want. */
    let styleCache = null;

    // A computed opacity as a number; only something unreadable counts as 1.
    const cssOpacity = value => {
        const n = parseFloat(value);
        return Number.isFinite(n) ? n : 1;
    };
    /* The blob URLs made for pen-stroke SVGs during a recording (see the
       trails in renderStill). Each has to outlive its image for as long as
       the image is being stamped, so they are revoked together when the
       recording ends - and taken out of the image cache with them, which
       otherwise kept a promise per dead URL for the life of the page. */
    let recordingUrls = [];

    function endRecording() {
        styleCache = null;
        for (const url of recordingUrls) {
            URL.revokeObjectURL(url);
            cache.delete(url);
        }
        recordingUrls = [];
        /* And every picture that has finished loading is let go as well
           (30 Nov 2026, the /wizard scan): the cache kept every src it was
           ever asked for for the life of the Warren tab - each resized
           /.netlify/images copy of a picture, the pictures since replaced -
           so it only ever grew. One still loading is kept, because something
           is waiting on it. The next recording fetches from the browser's own
           cache, which is quick. */
        for (const [src, entry] of cache) {
            if (entry.settled) cache.delete(src);
        }
    }

    /* ONE RECORDING AT A TIME (30 Nov 2026, the /wizard scan). The cache,
       the blob URLs and the kept paper above are shared by the whole module,
       and a second record() started while one was running had the first
       one's endRecording() empty them under it - the second then ran
       uncached at about a second a frame. The panel no longer lets a second
       one start, and this is the backstop for anything else that calls
       record(). `cancelled` is set by stop(), and looked at between frames. */
    let recordingNow = false;
    let cancelled = false;

    function infoFor(el) {
        if (styleCache) {
            const hit = styleCache.get(el);
            if (hit) return hit;
        }
        const style = getComputedStyle(el);
        const origin = style.transformOrigin.split(" ").map(parseFloat);
        const info = {
            ox: origin[0] || 0,
            oy: origin[1] || 0,
            left: el.offsetLeft,
            top: el.offsetTop,
            w: el.offsetWidth,
            h: el.offsetHeight,
            // A real 0 stays 0 (18 Nov 2026, the bug scan: `|| 1` drew a
            // faded-out element at full strength).
            opacity: cssOpacity(style.opacity),
            matrix: style.transform && style.transform !== "none"
                ? new DOMMatrixReadOnly(style.transform) : null,
            background: urlIn(style.backgroundImage),
            backgroundColor: style.backgroundColor,
            colour: style.color,
            font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
            lineHeight: parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.05,
            textShadow: style.textShadow,
            filter: style.filter,
            blend: style.mixBlendMode
        };
        if (styleCache) styleCache.set(el, info);
        return info;
    }

    /* Puts the context into an element's own space: its box at (0, 0), its
       transform applied about its own origin, so a rotated footprint or a
       scaled name draws exactly where the page has it. */
    function enterElement(ctx, el, alpha) {
        const info = infoFor(el);
        ctx.save();
        // An explicit alpha wins: it is the band's answer for the frame being
        // drawn, and the element's own opacity is the editor's answer for the
        // zoom the editor is sitting at.
        ctx.globalAlpha *= alpha == null ? info.opacity : alpha;
        ctx.translate(info.left + info.ox, info.top + info.oy);
        if (info.matrix) {
            const m = info.matrix;
            ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        }
        ctx.translate(-info.ox, -info.oy);
        return info;
    }

    const cache = new Map();

    function load(src) {
        if (cache.has(src)) return cache.get(src).promise;
        const entry = { settled: false, promise: null };
        entry.promise = new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => { entry.settled = true; resolve(img); };
            /* A failure is not remembered (30 Nov 2026, the /wizard scan): it
               was kept as a rejected promise, so one network blip left that
               picture out of every GIF made until the page was reloaded. */
            img.onerror = () => {
                if (cache.get(src) === entry) cache.delete(src);
                reject(new Error("could not load " + src.slice(0, 60)));
            };
            img.src = src;
        });
        cache.set(src, entry);
        return entry.promise;
    }

    /* The lengths in a CSS shadow, in order, as numbers (30 Nov 2026, the
       /wizard scan). The computed value puts the colour FIRST -
       "rgba(124, 84, 42, 0.2) 0px 0px 300px 0px inset" - so the first number
       in it is a colour channel or the x-offset, never the blur. The blur is
       the third length; the colour is the rgb()/rgba() wherever it sits. */
    function shadowParts(value) {
        const text = String(value || "");
        if (!text || text === "none") return null;
        const colour = /rgba?\([^)]*\)/.exec(text);
        const lengths = (text.replace(/rgba?\([^)]*\)/g, " ").match(/-?\d+(?:\.\d+)?px/g) || []).map(parseFloat);
        return { colour: colour ? colour[0] : null, blur: lengths.length >= 3 ? lengths[2] : null };
    }

    const urlIn = value => {
        const m = /url\(["']?(.*?)["']?\)/.exec(value || "");
        return m ? m[1] : null;
    };

    // ---------- the paper ----------

    /* The sheet, rebuilt from the same four layers the stylesheet stacks:
       the lit gradient underneath, the two stains, and the grain on top.
       Read from the page's own custom properties rather than copied, so the
       GIF cannot end up on last month's parchment. */
    /* The paper's textures as the sheet itself sees them (30 Nov 2026, the
       /wizard scan). The stylesheet swaps the two stains for PNGs on a touch
       screen, and it does that on .wiz-paper, not on :root - so reading the
       root gave the GIF the SVG stains on every device, and the paper in it
       was not the one on the screen. The sheet's own computed style inherits
       the root's values and sees any override; the root is only the fallback
       for a page with no sheet. A url("/assets/img/wizard/stain-*.png") is
       drawn the same way as the data: URI form - it is same-origin, so it
       taints nothing. */
    function paperTextures(paperEl) {
        const read = el => {
            const style = getComputedStyle(el);
            return {
                grain: style.getPropertyValue("--wiz-grain").trim(),
                fine: style.getPropertyValue("--wiz-stain-fine").trim(),
                coarse: style.getPropertyValue("--wiz-stain-coarse").trim()
            };
        };
        const own = paperEl ? read(paperEl) : null;
        const root = read(document.documentElement);
        return {
            grain: (own && own.grain) || root.grain,
            fine: (own && own.fine) || root.fine,
            coarse: (own && own.coarse) || root.coarse
        };
    }

    async function drawPaper(ctx, w, h, paperEl) {
        const root = getComputedStyle(document.documentElement);
        const tone = name => root.getPropertyValue(name).trim();
        const textures = paperTextures(paperEl);

        // radial-gradient(ellipse at 50% 42%, lit 0%, paper 38%, deep 100%)
        ctx.save();
        ctx.translate(w * 0.5, h * 0.42);
        ctx.scale(1, h / w);
        const reach = Math.hypot(w * 0.5, (w / h) * h * 0.58);
        const sheet = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
        sheet.addColorStop(0, tone("--wiz-paper-lit") || "#ecd6ad");
        sheet.addColorStop(0.38, tone("--wiz-paper") || "#e0c193");
        sheet.addColorStop(1, tone("--wiz-paper-deep") || "#c39c65");
        ctx.fillStyle = sheet;
        ctx.fillRect(-w, -h * 2, w * 2, h * 4);
        ctx.restore();

        // The stains, each laid once across the whole sheet, and the grain
        // tiled at the size the stylesheet tiles it.
        for (const value of [textures.coarse, textures.fine]) {
            const src = urlIn(value);
            if (!src) continue;
            try { ctx.drawImage(await load(src), 0, 0, w, h); } catch (e) { /* a stain is not worth failing over */ }
        }
        const grainSrc = urlIn(textures.grain);
        if (grainSrc) {
            try {
                const grain = await load(grainSrc);
                const tile = ctx.createPattern(grain, "repeat");
                /* At 260 map pixels a tile, as the stylesheet's
                   background-size has it (30 Nov 2026, the /wizard scan): the
                   pattern was tiling at the SVG's own 220. */
                const across = grain.naturalWidth || grain.width;
                if (tile && across && tile.setTransform && window.DOMMatrix) {
                    tile.setTransform(new DOMMatrix().scale(260 / across));
                }
                ctx.save();
                ctx.fillStyle = tile;
                ctx.fillRect(0, 0, w, h);
                ctx.restore();
            } catch (e) { /* same */ }
        }

        /* The vignette where the sheet meets the table. An inset box-shadow
           has no canvas equivalent, so it is four edge gradients — which is
           what an inset shadow on a rectangle looks like anyway. */
        /* (30 Nov 2026, the /wizard scan.) This read the FIRST number in the
           computed shadow, which is "0" - the computed value starts with the
           colour and then the x-offset - so the vignette was zero wide and
           no GIF ever had one. The blur is now the third length. And it is
           drawn whatever the page's shadow says, at the page's look of today
           (300px, rgba(124, 84, 42, 0.20)) when the sheet has none or it
           cannot be read: the shadow may be taken off the page's sheet for
           speed, and the GIF should still look like the map. */
        const shade = shadowParts(paperEl ? getComputedStyle(paperEl).boxShadow : "");
        const blur = shade && shade.blur > 0 ? shade.blur : 300;
        const edgeColour = (shade && shade.colour) || "rgba(124, 84, 42, 0.20)";
        const reachIn = Math.min(w, h) * 0.12 * Math.min(2, blur / 300);
        const clear = edgeColour.replace(/rgba?\(([^,]+),([^,]+),([^,)]+)(?:,[^)]*)?\)/, "rgba($1,$2,$3, 0)");
        const edges = [
            [0, 0, reachIn, 0], [w, 0, w - reachIn, 0],
            [0, 0, 0, reachIn], [0, h, 0, h - reachIn]
        ];
        for (const [x0, y0, x1, y1] of edges) {
            const g = ctx.createLinearGradient(x0, y0, x1, y1);
            try {
                g.addColorStop(0, edgeColour);
                g.addColorStop(1, clear);
            } catch (e) {
                g.addColorStop(0, "rgba(124, 84, 42, 0.20)");
                g.addColorStop(1, "rgba(124, 84, 42, 0)");
            }
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
        }
    }

    /* ---------- what a visitor would see ----------

       The editor draws things a visitor never sees, and it has to: a room
       hidden from the map is still a record somebody has to be able to find
       in order to unhide it, and a name that only appears at 3x has to be
       findable at 1x in order to be moved. Both are drawn as ghosts.

       A GIF is not the editor. It is the map as it goes out, so a hidden
       room must not be in it at all, and a name set to appear at 3x must
       appear when the animation passes 3x — which is the whole reason the
       frames below are drawn one at a time rather than cropped out of a
       single still.

       Whether a thing is drawn, and how strongly, is asked of the map's own
       band arithmetic rather than worked out again here. The editor's DOM
       cannot answer it: what its opacity says is what a ghost looks like at
       the zoom the editor happens to be sitting at. */
    let attached = null;

    function attach(view) { attached = view; }

    function recordFor(el) {
        if (!attached) return null;
        const id = el.dataset && el.dataset.id;
        if (!id) return null;
        const kind = el.dataset.kind;
        const list = kind === "room" ? attached.getRooms()
            : kind === "path" ? attached.getPaths()
            : kind === "layer" ? attached.getLayers()
            : null;
        return list ? list.find(r => r.id === id) || null : null;
    }

    /* How strongly this element is drawn in a frame at the given zoom, or 0
       for one a visitor would never see at all. Without a view attached
       nothing is filtered and the page's own opacity stands, which is what
       the public map's DOM already means. */
    /* WHAT A VISITOR'S MAP DOES NOT HAVE AT ALL (30 Sept 2026).

       `hidden` was the only test, and it is not the public map's. The public
       GET (netlify/functions/wizard.js) also leaves out every room and trail
       an enabled secret is holding back, and every trail with a room at
       either end that is not on the map — so a GIF made in the editor drew
       the secret passages in full, footprints and names, into the one thing
       made to be shared. The same subtraction, from the same records: the
       editor's copy carries the reveals, and the view keeps them. Worked out
       once per frame in renderStill, not per element. */
    let offMap = null;

    function visitorOffMap() {
        if (!attached) return null;
        const rooms = new Set();
        const paths = new Set();
        const reveals = attached.getReveals ? attached.getReveals() : [];
        for (const reveal of reveals || []) {
            if (!reveal || reveal.enabled === false) continue;
            for (const id of reveal.rooms || []) rooms.add(String(id));
            for (const id of reveal.paths || []) paths.add(String(id));
        }
        const known = new Set();
        for (const room of attached.getRooms()) {
            known.add(room.id);
            if (room.hidden) rooms.add(room.id);
        }
        const gone = id => !!id && (rooms.has(id) || !known.has(id));
        for (const path of attached.getPaths()) {
            if (path.hidden || gone(path.from) || gone(path.to)) paths.add(path.id);
        }
        return { rooms, paths };
    }

    function publicAlpha(el, atZoom) {
        const record = recordFor(el);
        if (!record) return cssOpacity(getComputedStyle(el).opacity);
        if (record.hidden) return 0;
        if (offMap) {
            const kind = el.dataset.kind;
            if (kind === "room" && offMap.rooms.has(record.id)) return 0;
            if (kind === "path" && offMap.paths.has(record.id)) return 0;
        }
        const band = attached.bandOpacityAt ? attached.bandOpacityAt(record, atZoom) : 1;
        const own = record.opacity == null ? 1 : Number(record.opacity);
        /* An unwalked room is dimmed on the public map (applyBands in
           js/wizard-map.js), so it is here too (30 Nov 2026, the /wizard
           scan). */
        const walked = el.dataset.kind === "room" && record.status === "unwalked" ? 0.7 : 1;
        return band * own * walked;
    }

    // The zoom the map would be at with this much of it across the stage —
    // the number the bands are written in terms of.
    function zoomForShot(stageEl, shot) {
        if (!attached || !attached.getFit) return null;
        const fit = attached.getFit();
        const stageWidth = stageEl.getBoundingClientRect().width;
        if (!fit || !stageWidth || !shot.w) return null;
        return stageWidth / (fit * shot.w);
    }

    // ---------- the still ----------

    /* The paper on its own, drawn once and kept.

       It is the one part of the map that never changes between frames — no
       zoom band touches it and nothing can hide it — and it is also the
       slowest part, because the two stains are big SVG filters the browser
       has to rasterise. Drawn per frame it dominated everything; drawn once
       and stamped, it costs a single drawImage. */
    let paperKeep = null;

    async function paperStill(canvasEl, width) {
        const { w: mapW, h: mapH } = mapSize(canvasEl);
        /* Kept per sheet SIZE as well as per width (1 Oct 2026): saving new
           map dimensions in the same sitting left the old sheet's paper
           here, stretched to the new shape on every frame after. */
        /* And per texture (30 Nov 2026, the /wizard scan): the stains are
           PNGs on a touch screen and SVGs elsewhere, and a tablet turned into
           a laptop changes which, so the paper kept from before the switch
           is not this paper any more. */
        const paperEl = canvasEl.querySelector(".wiz-paper");
        const t = paperTextures(paperEl);
        const look = [t.grain, t.fine, t.coarse].join("\n");
        if (paperKeep && paperKeep.width === Math.round(width)
            && paperKeep.mapW === mapW && paperKeep.mapH === mapH
            && paperKeep.look === look) return paperKeep;
        const sheet = document.createElement("canvas");
        sheet.width = Math.round(width);
        sheet.height = Math.round(mapH * (width / mapW));
        const ctx = sheet.getContext("2d");
        ctx.scale(width / mapW, width / mapW);
        await drawPaper(ctx, mapW, mapH, paperEl);
        sheet.mapW = mapW;
        sheet.mapH = mapH;
        sheet.look = look;
        paperKeep = sheet;
        return sheet;
    }

    /* Draws the map, in map coordinates, either whole or through a window.

       With a `shot` it draws that rectangle of the map into a canvas of the
       given size — one frame of the animation. Without one it draws the
       whole sheet, which is what the preview and any debugging want. Either
       way the body below is the same code working in map pixels, because
       the only difference between the two is the transform set up here.

       `clip` is that rectangle in map pixels, and everything outside it is
       skipped. It matters most exactly where the work is heaviest: at the
       close end of a zoom there are sixteen hundred footprints on the sheet
       and perhaps forty of them in shot. */
    async function renderStill(stageEl, canvasEl, opts) {
        const { w: mapW, h: mapH } = mapSize(canvasEl);
        const shot = opts.shot;
        const onProgress = opts.onProgress;
        const atZoom = opts.atZoom;
        const width = opts.width;
        const still = opts.target || document.createElement("canvas");
        let scale;
        let clip;

        if (shot) {
            still.width = Math.round(width);
            still.height = Math.round(opts.height);
            scale = width / shot.w;
            const shotH = shot.w * (opts.height / width);
            clip = { x0: shot.cx - shot.w / 2, y0: shot.cy - shotH / 2, x1: shot.cx + shot.w / 2, y1: shot.cy + shotH / 2 };
        } else {
            scale = width / mapW;
            still.width = Math.round(width);
            still.height = Math.round(mapH * scale);
            clip = { x0: 0, y0: 0, x1: mapW, y1: mapH };
        }

        const ctx = still.getContext("2d");
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, still.width, still.height);
        ctx.imageSmoothingQuality = "high";
        // The table showing where the sheet does not reach, as on the page.
        ctx.fillStyle = getComputedStyle(document.documentElement)
            .getPropertyValue("--wiz-surround").trim() || "#241a11";
        ctx.fillRect(0, 0, still.width, still.height);
        ctx.setTransform(scale, 0, 0, scale, -clip.x0 * scale, -clip.y0 * scale);

        /* What the frame ended up containing. Returned rather than kept
           private because "did the hidden rooms stay out of it" is a
           question worth being able to ask of a real frame rather than of
           the code that draws one. */
        const drew = { rooms: 0, trails: 0, layers: 0, skippedHidden: 0, skippedBand: 0, skippedOffscreen: 0 };
        offMap = visitorOffMap();
        // Counted as hidden in `drew`: from a visitor's side, that is what
        // they are.
        const offMapRecord = el => {
            const record = recordFor(el);
            if (!record) return false;
            if (record.hidden) return true;
            const kind = el.dataset.kind;
            return !!offMap && ((kind === "room" && offMap.rooms.has(record.id))
                || (kind === "path" && offMap.paths.has(record.id)));
        };

        const inShot = (x, y, w, h) =>
            x + w >= clip.x0 && x <= clip.x1 && y + h >= clip.y0 && y <= clip.y1;

        ctx.drawImage(await paperStill(canvasEl, opts.paperWidth || 1600), 0, 0, mapW, mapH);
        if (onProgress) onProgress(0.15);

        /* An uploaded background, if this map has one, sits on the paper.
           The close-up sheet (img.wiz-bg-detail) is drawn only in frames at
           or past the zoom it comes in at (30 Nov 2026, the /wizard scan): it
           matched img.wiz-bg as well, so it was drawn at full strength in
           every frame, over the small sheet, whatever the zoom. */
        const mapRecord = attached && attached.getMap ? attached.getMap() : null;
        const detailAt = Number(mapRecord && mapRecord.backgroundDetailZoom) || 2.5;
        for (const bg of canvasEl.querySelectorAll("img.wiz-bg")) {
            if (bg.classList.contains("wiz-bg-detail") && !(atZoom != null && atZoom >= detailAt)) continue;
            try { ctx.drawImage(await load(bg.currentSrc || bg.src), 0, 0, mapW, mapH); } catch (e) {}
        }

        // The pictures, each with its own turn, flip and fading.
        for (const layer of canvasEl.querySelectorAll("img.wiz-layer")) {
            const alpha = publicAlpha(layer, atZoom);
            if (alpha < 0.02) { if (offMapRecord(layer)) drew.skippedHidden++; else drew.skippedBand++; }
            if (alpha < 0.02) continue;
            if (!inShot(layer.offsetLeft - layer.offsetWidth, layer.offsetTop - layer.offsetHeight,
                layer.offsetWidth * 2, layer.offsetHeight * 2)) continue;
            try {
                const img = await load(layer.currentSrc || layer.src);
                enterElement(ctx, layer, alpha);
                drew.layers++;
                const style = getComputedStyle(layer);
                if (style.filter && style.filter !== "none") ctx.filter = style.filter;
                if (style.mixBlendMode && style.mixBlendMode !== "normal") {
                    ctx.globalCompositeOperation = style.mixBlendMode;
                }
                ctx.drawImage(img, 0, 0, layer.offsetWidth, layer.offsetHeight);
                ctx.filter = "none";
                ctx.globalCompositeOperation = "source-over";
                ctx.restore();
            } catch (e) {}
        }
        if (onProgress) onProgress(0.45);

        /* The trails: footprints are sprites in rotated boxes, pen strokes
           and arrows are plain SVG. Both are drawn in the order the page has
           them, so a stroke that should sit under a name still does. */
        for (const trail of canvasEl.querySelectorAll(".wiz-trail")) {
            const alpha = publicAlpha(trail, atZoom);
            if (alpha < 0.02) { if (offMapRecord(trail)) drew.skippedHidden++; else drew.skippedBand++; }
            if (alpha < 0.02) continue;
            enterElement(ctx, trail, alpha);
            drew.trails++;
            for (const print of trail.querySelectorAll(".wiz-print")) {
                const step = infoFor(print);
                // The margin is the print itself: it is drawn about its own
                // centre and rotated, so its box can reach a little past
                // where offsetLeft says it starts.
                if (!inShot(step.left - step.w, step.top - step.h, step.w * 3, step.h * 3)) {
                    drew.skippedOffscreen++;
                    continue;
                }
                enterElement(ctx, print);
                try {
                    if (step.background) ctx.drawImage(await load(step.background), 0, 0, step.w, step.h);
                    else {
                        ctx.fillStyle = step.backgroundColor;
                        ctx.fillRect(0, 0, step.w, step.h);
                    }
                } catch (e) {}
                ctx.restore();
            }
            for (const svg of trail.querySelectorAll("svg")) {
                try {
                    /* Kept once a recording has asked for it. Serialising an
                       SVG, making a blob and waiting for the browser to
                       decode it is a real cost, and doing it again for every
                       frame of an animation that draws the same eleven pen
                       strokes fifty times is the same picture fifty times. */
                    const kept = styleCache && styleCache.get(svg);
                    if (kept) {
                        ctx.drawImage(kept, 0, 0, mapW, mapH);
                        continue;
                    }
                    const clone = svg.cloneNode(true);
                    clone.setAttribute("width", mapW);
                    clone.setAttribute("height", mapH);
                    if (!clone.getAttribute("viewBox")) clone.setAttribute("viewBox", `0 0 ${mapW} ${mapH}`);
                    // The stroke colours live in the stylesheet, which an SVG
                    // drawn as an image cannot reach — so they are copied on
                    // to each shape before it leaves the page.
                    /* Read with the editor's own marks taken off the trail
                       (30 Nov 2026, the /wizard scan): a selected trail's
                       arrowheads are amber and a picked one's are stronger,
                       and that went into the shared GIF. The classes come
                       off and go back on inside this one synchronous stretch,
                       so the page never paints without them and a selection
                       made while the GIF is being drawn is not disturbed. */
                    const marks = ["is-selected", "is-picked", "is-trail-from", "is-unlocked"]
                        .filter(c => trail.classList.contains(c));
                    marks.forEach(c => trail.classList.remove(c));
                    const from = [...svg.querySelectorAll("path, line, polyline, circle")];
                    try {
                        [...clone.querySelectorAll("path, line, polyline, circle")].forEach((node, i) => {
                            const live = from[i];
                            if (!live) return;
                            const cs = getComputedStyle(live);
                            node.setAttribute("stroke", cs.stroke);
                            node.setAttribute("fill", cs.fill);
                            node.setAttribute("stroke-width", cs.strokeWidth);
                            node.setAttribute("stroke-linecap", cs.strokeLinecap);
                            node.setAttribute("opacity", cs.opacity);
                            node.removeAttribute("class");
                        });
                    } finally {
                        marks.forEach(c => trail.classList.add(c));
                    }
                    const markup = new XMLSerializer().serializeToString(clone);
                    const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
                    const img = await load(url);
                    ctx.drawImage(img, 0, 0, mapW, mapH);
                    // Held against the element itself while a recording is
                    // running, and let go with the cache when it ends. The
                    // blob URL has to outlive the image, so it is not revoked
                    // until then either.
                    if (styleCache) { styleCache.set(svg, img); recordingUrls.push(url); }
                    else { URL.revokeObjectURL(url); cache.delete(url); }
                } catch (e) {}
            }
            ctx.restore();
        }
        if (onProgress) onProgress(0.8);

        // The names, in the hand the page is lettered in.
        await document.fonts.ready;
        for (const room of canvasEl.querySelectorAll(".wiz-room")) {
            const name = infoFor(room);
            const alpha = publicAlpha(room, atZoom);
            if (alpha < 0.02) { if (offMapRecord(room)) drew.skippedHidden++; else drew.skippedBand++; }
            if (alpha < 0.02) continue;
            // Names are scaled about their middle, so allow for the biggest
            // of them reaching well past its own box.
            if (!inShot(name.left - name.w * 3, name.top - name.h * 3, name.w * 7, name.h * 7)) {
                drew.skippedOffscreen++;
                continue;
            }
            enterElement(ctx, room, alpha);
            drew.rooms++;
            ctx.fillStyle = name.colour;
            ctx.font = name.font;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            if (name.textShadow && name.textShadow !== "none") {
                // The blur is the third length, not the first (30 Nov 2026,
                // the /wizard scan: that was the x-offset).
                const halo = shadowParts(name.textShadow);
                if (halo && halo.colour) {
                    ctx.shadowColor = halo.colour;
                    ctx.shadowBlur = halo.blur != null ? halo.blur : 4;
                }
            }
            /* Without the sheet's "(1)", "(2)" (1 Oct 2026). The editor letters
               its names with them — telling seven corridors apart is its job
               — and this read the editor's own text, so a shared GIF said
               "Grand Staircase (2)" where the public map says "Grand
               Staircase". Same rule as roomName in js/wizard-map.js. */
            /* A room lettered with a cut-out from the drawing (labelImage)
               is drawn with the cut-out, as the public map shows it (30 Nov
               2026, the /wizard scan) - not with the typeset name, which on
               the page is only the hidden accessible name behind it. Only a
               same-origin one: anything else would taint the frame and lose
               the whole GIF. The typeset name stays the fallback. */
            const ink = room.querySelector("img.wiz-room-ink");
            let inkSrc = null;
            if (ink && ink.complete && ink.naturalWidth) {
                try {
                    const u = new URL(ink.currentSrc || ink.src, location.href);
                    if (u.origin === location.origin || u.protocol === "data:") inkSrc = u.href;
                } catch (e) { inkSrc = null; }
            }
            if (inkSrc) {
                try {
                    ctx.drawImage(await load(inkSrc), ink.offsetLeft, ink.offsetTop, ink.offsetWidth, ink.offsetHeight);
                    ctx.shadowBlur = 0;
                    ctx.restore();
                    continue;
                } catch (e) { /* fall through to the lettering */ }
            }
            const lines = room.textContent.trim().replace(/\s*\(\d+\)\s*$/, "")
                .split("\n").map(s => s.trim()).filter(Boolean);
            const top = name.h / 2 - ((lines.length - 1) * name.lineHeight) / 2;
            lines.forEach((line, i) => ctx.fillText(line, name.w / 2, top + i * name.lineHeight));
            ctx.shadowBlur = 0;
            ctx.restore();
        }
        if (onProgress) onProgress(1);
        return { still, mapW, mapH, scale, drew };
    }

    // ---------- the walk between two shots ----------

    /* Zoom is interpolated in log space, and it matters. Stepping the width
       linearly from a whole map to one room spends most of the animation
       creeping across the wide end and then lunges through the last stretch:
       the eye reads zoom as doublings, not as pixels. In log space every
       frame is the same proportional step, which is what "smooth" means
       here.

       Eased at both ends on top of that, so the move starts from rest and
       arrives at rest rather than snapping into motion. */
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    function shotAt(from, to, t) {
        const e = ease(t);
        const w = Math.exp(Math.log(from.w) + (Math.log(to.w) - Math.log(from.w)) * e);
        return {
            cx: from.cx + (to.cx - from.cx) * e,
            cy: from.cy + (to.cy - from.cy) * e,
            w
        };
    }

    /* Makes the GIF. Yields to the browser between frames so the editor
       stays answerable — a hundred frames of nearest-colour matching is
       seconds of work, and a locked page for the whole of it would look like
       a crash. */
    async function record(opts) {
        const { stage, canvas, from, to, width, height, frames, fps, onProgress } = opts;
        if (recordingNow) throw new Error("a GIF is already being made");
        recordingNow = true;
        cancelled = false;
        // Everything from here is inside the try, so the flag is always let go.
        try {
            return await recordOnce(stage, canvas, from, to, width, height, frames, fps, onProgress);
        } finally {
            recordingNow = false;
        }
    }

    // Stops a recording at the next frame; record() then rejects with
    // err.cancelled set.
    function stop() { if (recordingNow) cancelled = true; }

    async function recordOnce(stage, canvas, from, to, width, height, frames, fps, onProgress) {
        const shots = [];
        for (let i = 0; i < frames; i++) {
            shots.push(shotAt(from, to, frames === 1 ? 1 : i / (frames - 1)));
        }

        /* The paper is drawn once and every frame stamps it, but everything
           on top of it is drawn per frame, and that is not an optimisation
           lost — it is the point. A name set to appear at 3x has to appear
           when the animation passes 3x, and a single still cropped a hundred
           ways can only ever show one answer to that question.

           AT THE SIZE THE CLOSEST FRAME NEEDS (30 Nov 2026, the /wizard
           scan). It was always 1600px wide, so at the close end of a zoom
           (8x on a 5400px sheet) the paper was enlarged about 2.4 times and
           the grain went soft. Now it is as wide as the narrowest shot asks
           for, never under 1600, never past the sheet's own width, and never
           past sixteen million pixels in all - the most an iPhone will give
           one canvas. */
        const { w: mapW, h: mapH } = mapSize(canvas);
        const narrowest = Math.min(from.w, to.w);
        const areaCap = Math.sqrt(16e6 * mapW / Math.max(1, mapH));
        const paperWidth = Math.round(Math.max(1600, Math.min(mapW, areaCap,
            narrowest > 0 ? width * mapW / narrowest : 1600)));
        await paperStill(canvas, paperWidth);

        /* Nothing on the map moves while a GIF is being made, so every
           element is measured once and the answers kept for the whole run.
           Without this each frame asked sixteen hundred footprints what
           shape and colour they were, which is a style resolution apiece and
           took about a second a frame. */
        styleCache = new Map();

        /* ONE FRAME'S PIXELS AT A TIME.

           This used to draw every frame, keep every frame's ImageData in an
           array, and only then encode - and an ImageData is four bytes a
           pixel. Twenty seconds at 25fps at 900px wide is five hundred frames
           of 2.7MB: well over a gigabyte held at once, which is a tab that
           dies rather than a GIF that is slow.

           The palette is what forced it: the GIF's colour table goes in the
           header, so it has to be learnt from the frames before any frame can
           be written. So it is done in two passes over the SHOTS rather than
           one over stored pixels. The first draws only the frames the table
           is learnt from (every fourth, and the last) and lets each go; the
           second draws every frame and hands it straight to the encoder,
           which keeps only its compressed bytes (see write() in
           js/gif-encode.js). Drawing a quarter of the frames twice is the
           price, and it is a small one next to the encode.

           try/finally so a frame that throws half-way still lets go of the
           measurements and the blob URLs - they were left behind on failure
           before, and the next recording then drew from a stale cache. */
        try {
            const out = document.createElement("canvas");
            const gif = window.GifEncode.begin(width, height, { delay: Math.round(100 / fps) });
            const ctx = out.getContext("2d", { willReadFrequently: true });
            const draw = async i => {
                // Stopped from the panel: thrown between frames, so the
                // finally below still lets everything go.
                if (cancelled) {
                    const err = new Error("stopped");
                    err.cancelled = true;
                    throw err;
                }
                const shot = shots[i];
                await renderStill(stage, canvas, { shot, width, height, atZoom: zoomForShot(stage, shot), target: out, paperWidth });
                return ctx.getImageData(0, 0, width, height);
            };

            /* Every fourth frame is enough to learn the colours: consecutive
               frames of a zoom are the same drawing at a slightly different
               size. The first and last are always studied, because those two
               are where a colour that appears nowhere else — the far end of a
               fade — is most likely to live. */
            const studied = shots.map((_, i) => i).filter(i => i % 4 === 0 || i === shots.length - 1);
            for (let k = 0; k < studied.length; k++) {
                gif.study(await draw(studied[k]));
                if (onProgress) onProgress(0.2 * ((k + 1) / studied.length), "Learning the colours");
                await new Promise(r => setTimeout(r));
            }

            for (let i = 0; i < shots.length; i++) {
                gif.write(await draw(i));
                if (onProgress) onProgress(0.2 + 0.8 * ((i + 1) / shots.length), "Frame " + (i + 1));
                await new Promise(r => setTimeout(r));
            }
            if (onProgress) onProgress(1, "Done");
            return gif.finish();
        } finally {
            // Let the measurements go: the next recording may be of a map
            // that has been edited since, and a stale box is a footprint drawn
            // where it used to be.
            endRecording();
        }
    }

    /* THE MOST FRAMES ONE GIF WILL BE MADE OF. Even encoded as they go, a
       GIF's frames are all in memory until it is saved, and past about this
       many the file is too big to paste anywhere it would be seen. When the
       seconds and the frame rate asked for come to more, the rate is lowered
       to fit and the panel says so - the length is the thing a person chose
       on purpose; the smoothness is the thing they will not miss. */
    const MAX_FRAMES = 240;

    // ---------- the panel in the editor ----------

    function mount() {
        const panel = document.getElementById("wiz-gif-panel");
        const stage = document.getElementById("wiz-admin-stage");
        const canvas = document.getElementById("wiz-admin-canvas");
        if (!panel || !stage || !canvas) return;

        const $ = id => document.getElementById(id);
        const startOut = $("wiz-gif-start-out");
        const endOut = $("wiz-gif-end-out");
        const status = $("wiz-gif-status");
        const make = $("wiz-gif-make");
        const result = $("wiz-gif-result");
        const preview = $("wiz-gif-preview");
        const save = $("wiz-gif-save");
        const sizeOut = $("wiz-gif-size");
        let from = null;
        let to = null;
        let madeUrl = null;

        /* A field's value held to the min and max the field itself declares.
           A number input's max only limits its arrows: typing 90 into a box
           that says max="25" gives 90, and 90fps is what got drawn. */
        function bounded(id, fallback) {
            const el = $(id);
            let v = Number(el.value);
            if (!Number.isFinite(v) || el.value === "") v = fallback;
            const lo = el.min === "" ? -Infinity : Number(el.min);
            const hi = el.max === "" ? Infinity : Number(el.max);
            return Math.min(hi, Math.max(lo, v));
        }

        // What will actually be made: the seconds asked for, and the rate
        // lowered if the two together come to more than MAX_FRAMES.
        function plan() {
            const seconds = bounded("wiz-gif-seconds", 5);
            const asked = bounded("wiz-gif-fps", 12);
            const fps = seconds * asked > MAX_FRAMES
                ? Math.max(1, Math.floor(MAX_FRAMES / seconds))
                : asked;
            const frames = Math.max(2, Math.min(MAX_FRAMES, Math.round(seconds * fps)));
            const note = fps !== asked
                ? ` Capped at ${MAX_FRAMES} frames, so ${fps}fps rather than ${asked}.`
                : "";
            return { seconds, fps, frames, note };
        }

        const outWidth = () => Math.round(bounded("wiz-gif-width", 480));
        /* The GIF is the stage's shape, held to at most half as tall again
           as it is wide (30 Nov 2026, the /wizard scan): Expand on a tall
           window made 900x1600 GIFs. And 0 when the stage has no size at all
           - the panel collapsed or hidden when Make was pressed - which the
           callers refuse with a message rather than an IndexSizeError. */
        const outHeight = () => {
            const box = stage.getBoundingClientRect();
            if (!box.width || !box.height) return 0;
            return Math.max(1, Math.round(outWidth() * Math.min(1.5, box.height / box.width)));
        };

        /* How long the GIF really runs (30 Nov 2026, the /wizard scan). A
           GIF's frame delay is whole hundredths of a second, so 12fps is
           8cs a frame - really 12.5fps - and "5 seconds" played as 4.8. */
        const realSeconds = p => (p.frames * Math.max(1, Math.round(100 / p.fps))) / 100;

        /* While a GIF is being made nothing that would start another, or
           change the one being made, can be pressed (30 Nov 2026, the /wizard
           scan): estimate() used to switch Make back on at every keystroke
           in the boxes, and a second press started a second recording that
           the first then emptied the caches under. */
        let recording = false;
        const cancel = $("wiz-gif-cancel");
        const runControls = ["wiz-gif-set-start", "wiz-gif-set-end", "wiz-gif-width", "wiz-gif-seconds", "wiz-gif-fps"]
            .map($).filter(Boolean);
        function setRecording(on) {
            recording = on;
            runControls.forEach(el => { el.disabled = on; });
            make.disabled = on || !from || !to;
            // style.display, not `hidden`: .admin-action-pill's own display
            // wins over the hidden attribute.
            if (cancel) { cancel.style.display = on ? "" : "none"; cancel.disabled = false; }
        }
        if (cancel) {
            cancel.addEventListener("click", () => {
                if (!recording) return;
                cancel.disabled = true;
                status.textContent = "Stopping…";
                stop();
            });
        }

        /* Said in the units the person is thinking in — how much of the map
           is in shot — rather than in the pixels it happens to be stored as.
           "A tenth of the map across" is a thing you can picture; "540" is
           not. */
        function describe(shot) {
            const { w: mapW, h: mapH } = mapSize(canvas);
            const share = shot.w / mapW;
            // A percentage rather than "a fifth of the map": the fractions
            // read well down to about a quarter and then start saying "a 7th"
            // and "a 13th", which nobody pictures.
            const across = share >= 0.98 ? "the whole map"
                : share >= 0.45 ? "about half the map"
                : `${Math.round(share * 100)}% of the map across`;
            return `${across}, centred on ${Math.round(shot.cx / mapW * 100)}% / ${Math.round(shot.cy / mapH * 100)}%`;
        }

        function estimate() {
            if (!from || !to) return;
            /* Measured on this map rather than guessed: a 480x409 GIF of 48
               frames came out at 1.4MB, which is about a byte for every six
               pixels. It is an estimate and says so — a run that spends
               longer on the close, busy end of the map will beat it, and one
               held on empty parchment will come in under. */
            if (recording) return;
            const p = plan();
            const bytes = outWidth() * outHeight() * p.frames * 0.16;
            const mb = bytes / 1048576;
            const secs = realSeconds(p);
            const runs = Math.abs(secs - p.seconds) >= 0.05 ? ` It will run ${secs.toFixed(1)}s.` : "";
            status.textContent = `${p.frames} frames, about ${mb < 1 ? Math.round(bytes / 1024) + "KB" : mb.toFixed(1) + "MB"}.${p.note}${runs}`;
            make.disabled = false;
        }

        $("wiz-gif-set-start").addEventListener("click", () => {
            from = currentShot(stage, canvas);
            startOut.textContent = describe(from);
            estimate();
        });

        $("wiz-gif-set-end").addEventListener("click", () => {
            to = currentShot(stage, canvas);
            endOut.textContent = describe(to);
            estimate();
        });

        ["wiz-gif-width", "wiz-gif-seconds", "wiz-gif-fps"].forEach(id => {
            $(id).addEventListener("input", () => { if (from && to) estimate(); });
            /* And on leaving the box, the number in it is put back inside its
               limits, so what the field says is what will be made. Not on
               every keystroke: typing "12" passes through "1" on the way. */
            $(id).addEventListener("change", () => {
                const el = $(id);
                const v = bounded(id, Number(el.defaultValue) || 0);
                if (String(v) !== el.value) el.value = String(v);
                if (from && to) estimate();
            });
        });

        make.addEventListener("click", async () => {
            if (!from || !to || recording) return;
            const width = outWidth();
            const height = outHeight();
            if (!width || !height) {
                status.textContent = "The map has no size just now — open the atlas panel so the map shows, then try again.";
                return;
            }
            const p = plan();
            setRecording(true);
            result.hidden = true;
            try {
                const blob = await record({
                    stage, canvas, from, to,
                    width, height,
                    frames: p.frames, fps: p.fps,
                    onProgress: (at, label) => { if (!cancelled) status.textContent = `${label}… ${Math.round(at * 100)}%`; }
                });
                if (madeUrl) URL.revokeObjectURL(madeUrl);
                madeUrl = URL.createObjectURL(blob);
                preview.src = madeUrl;
                save.href = madeUrl;
                const kb = blob.size / 1024;
                sizeOut.textContent = kb > 1024 ? (kb / 1024).toFixed(1) + "MB" : Math.round(kb) + "KB";
                result.hidden = false;
                status.textContent = `${p.frames} frames, ${realSeconds(p).toFixed(1)}s, made.${p.note}`;
            } catch (err) {
                status.textContent = err && err.cancelled
                    ? "Stopped. Nothing was made."
                    : "Couldn't make it — " + ((err && err.message) || "try again.");
            }
            setRecording(false);
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mount);
    } else {
        mount();
    }

    return { currentShot, renderStill, record, stop, mapSize, mount, attach };
})();
