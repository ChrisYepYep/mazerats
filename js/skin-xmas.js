/* THE CHRISTMAS SKIN (25 Oct 2026, the owner's: "create a snow/ice skin of
   the maze rats website, for christmas ... it'll need the ability to be
   applied and removed like the recolours").

   Loaded only while the skin is on: js/skin-wear.js decides that, and calls
   SiteSkins.xmas.start() / .stop(). Everything here is drawn in the browser,
   once per element, for that element's own width: the Fallin' Furni HUD's
   snow cap and icicles (tools/ff-snowcap.js, tools/ff-icicles.js)
   generalised from one fixed 200px panel to any box, any corner radius, the
   tops of letters and the outlines of sprites. Seeded from the element and
   its width, so a window gets the same snow on every visit and no two
   pieces share a drift.

   NOTHING HERE MOVES LAYOUT. Every piece is an absolutely positioned,
   pointer-events:none, aria-hidden child, the snowfall is one fixed canvas,
   and a host is only given position:relative when it was static (and given
   it back on stop()). stop() removes every node, timer and observer this
   file made, so taking the skin off leaves the page exactly as it was. */
(function () {
    "use strict";
    if (window.SiteSkins && window.SiteSkins.xmas) return;

    /* The atlas: snow falls, but nothing settles at the foot of the page (1 Dec 2026, the owner's). */
    const NO_GROUND = !!(document.body && document.body.dataset.page === "wizard");
    const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");

    // ---------- seeded randomness ----------
    function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function prng(seed) {
        return function () {
            seed |= 0; seed = seed + 0x6D2B79F5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }
    const smooth = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    // The lesser of a and b, rounded off over k where they meet: a capped drift becomes a dome, not a plateau.
    const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };

    // ---------- the ice palette: the frozen HUD's, exactly ----------
    const C = {
        O: [92, 146, 186],  K: [255, 255, 255], B: [232, 246, 255], S: [196, 228, 247], D: [160, 207, 237],
        I: [222, 243, 255], J: [158, 210, 242], T: [191, 230, 255], P: [240, 251, 255]
    };

    function Grid(w, h) {
        const px = new Array(w * h).fill(null);
        return {
            w, h,
            get: (x, y) => (x >= 0 && x < w && y >= 0 && y < h ? px[y * w + x] : null),
            set: (x, y, c) => { if (x >= 0 && x < w && y >= 0 && y < h) px[y * w + x] = c; },
            canvas() {
                const cv = document.createElement("canvas");
                cv.width = Math.max(1, w); cv.height = Math.max(1, h);
                const ctx = cv.getContext("2d");
                const img = ctx.createImageData(cv.width, cv.height);
                for (let i = 0; i < px.length; i++) {
                    const c = px[i]; if (!c) continue;
                    const v = Array.isArray(c) ? c : C[c];
                    img.data[i * 4] = v[0]; img.data[i * 4 + 1] = v[1]; img.data[i * 4 + 2] = v[2]; img.data[i * 4 + 3] = v.length > 3 ? v[3] : 255;
                }
                ctx.putImageData(img, 0, 0);
                return cv;
            }
        };
    }
    // A one-pixel outline round everything drawn, coloured by what it borders.
    function outline(g, pick) {
        const out = [];
        for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
            if (g.get(x, y)) continue;
            for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const c = g.get(x + a, y + b);
                if (c && !c.outline) { const o = pick(c, a, b); if (o) { out.push([x, y, o]); break; } }
            }
        }
        out.forEach(([x, y, o]) => g.set(x, y, o));
    }

    /* ---------- SOFT SNOW (17 Nov 2026) ----------
       The owner's pick of the mock-ups: the snow drawn soft, not as one-pixel
       art, everywhere it lies (windows, rows, tiles, letters, icons, the banks
       in a picture's corner), its ends tapering as the main window's always
       have. The shape is snowCap's own; only the drawing differs. The footer's
       drift stays pixel art (his: it "looks good, so don't amend that") and is
       what this takes after: long low swells, a lit crest, shade on the slopes
       that face away from the light, a cool band where it sits.

       Drawn at two or three times the screen's resolution (canvas.__k) with
       three by three samples a pixel, so its edge is anti-aliased and its
       shading graded; piece() shows it at its CSS size. */
    const SOFT = true;
    const SC = { K: [255, 255, 255], B: [238, 248, 255], S: [196, 226, 246], D: [158, 204, 236], O: [92, 146, 186] };
    const softK = () => ((window.devicePixelRatio || 1) >= 1.5 ? 3 : 2);
    const mixc = (a, b, t) => (t <= 0 ? a : t >= 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
    /* Paint a soft shape. topAt(x) is the surface of the snow at canvas x (null: none), botAt(x) where it ends below, slopeAt(x) + where the
       surface runs down to the right (facing away from the light), seAt(x) where it sits on its host (the cool band starts there). */
    function softPaint(W, H, topAt, botAt, slopeAt, seAt) {
        const k = softK(), N = 3, cv = document.createElement("canvas"); cv.width = W * k; cv.height = H * k; cv.__k = k;
        const ctx = cv.getContext("2d"), img = ctx.createImageData(cv.width, cv.height), px = img.data;
        for (let i = 0; i < cv.width; i++) {
            /* per sub-column: the surface, the bottom and the slope, once */
            const cols = []; for (let sx = 0; sx < N; sx++) { const x = (i + (sx + 0.5) / N) / k, t = topAt(x); cols.push(t == null ? null : { t, b: botAt(x), sl: slopeAt(x), se: seAt(x) }); }
            if (cols.every((c) => !c)) continue;
            for (let j = 0; j < cv.height; j++) {
                let cov = 0, rim = 0, r0 = 0, g0 = 0, b0 = 0;
                for (let sy = 0; sy < N; sy++) { const y = (j + (sy + 0.5) / N) / k;
                    for (const c of cols) { if (!c) continue;
                        if (y < c.t) { if (y >= c.t - 0.8) rim++; continue; }
                        if (y >= c.b) continue;
                        const d = y - c.t, sh = clamp01((c.sl - 0.04) * 7);
                        let col = mixc(SC.B, SC.K, clamp01(1 - d / 1.4) * (1 - sh * 0.6));          // the lit crest
                        col = mixc(col, SC.S, sh * clamp01(1 - (d - 0.6) / (1 + sh * 4)));          // a slope facing away, in shade
                        col = mixc(col, SC.S, clamp01((y - (c.se - 1.2)) / 2.2) * 0.9);            // where it sits on its host
                        if (y >= c.se + 1) col = mixc(col, SC.D, 0.55);
                        cov++; r0 += col[0]; g0 += col[1]; b0 += col[2]; } }
                if (!cov && !rim) continue;
                const tot = N * N, a = cov / tot, la = (rim / tot) * 0.7, A = a + la * (1 - a), w = A ? a / A : 0, q = (j * cv.width + i) * 4;
                const R = cov ? r0 / cov : 0, G = cov ? g0 / cov : 0, B = cov ? b0 / cov : 0;
                px[q] = R * w + SC.O[0] * (1 - w); px[q + 1] = G * w + SC.O[1] * (1 - w); px[q + 2] = B * w + SC.O[2] * (1 - w); px[q + 3] = Math.round(A * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        return cv;
    }
    /* snowCap's shape, soft: the depth before rounding, kept from changing faster than 0.6px a column (the footer's "within a pixel of its
       neighbours"), the surface smoothed over three columns, read between column centres so it slopes rather than steps. Its bottom is each
       column's own, so on a letter or an icon it still sits exactly on the art. */
    function softCap(a) {
        const { W, H, PX, n, hf, edge, o, rnd, TOPROOM } = a;
        const h = Float32Array.from(hf), e = new Array(W).fill(null);
        /* on a letter or an icon, never thinner than it can hold a crest and a body: anti-aliased, a one-pixel layer faded into the art */
        if (o.mode === "text") for (let x = 0; x < W; x++) if (h[x]) h[x] = Math.max(1.8, h[x]);
        for (let x = 0; x < W; x++) { const v = edge(x); e[x] = v == null || !h[x] ? null : v; if (e[x] == null) h[x] = 0; }
        /* ...except round something sitting on the edge (a clamp: the peeking rat), where the snow banks up against it as steeply as it likes:
           held to 0.6 a column it left a dark notch between the rat's side and the drift (17 Nov 2026, his: "the peeking rat is now not aligned quite right") */
        const free = new Uint8Array(W); for (const c of o.clamp || []) for (let x = Math.max(0, Math.floor(c.x0) + PX - 10); x < Math.min(W, Math.ceil(c.x1) + PX + 10); x++) free[x] = 1;
        for (let pass = 0; pass < 2; pass++) { for (let x = 1; x < W; x++) if (!free[x] && !free[x - 1] && h[x] && h[x - 1] && h[x] - h[x - 1] > 0.6) h[x] = h[x - 1] + 0.6;
            for (let x = W - 2; x >= 0; x--) if (!free[x] && !free[x + 1] && h[x] && h[x + 1] && h[x] - h[x + 1] > 0.6) h[x] = h[x + 1] + 0.6; }
        const t0 = new Float32Array(W).fill(NaN); for (let x = 0; x < W; x++) if (h[x]) t0[x] = e[x] - h[x];
        const ts = new Float32Array(W).fill(NaN); for (let x = 0; x < W; x++) { if (isNaN(t0[x])) continue; if (free[x]) { ts[x] = t0[x]; continue; } const l = isNaN(t0[x - 1]) ? t0[x] : t0[x - 1], r = isNaN(t0[x + 1]) ? t0[x] : t0[x + 1]; ts[x] = (l + 2 * t0[x] + r) / 4; }
        const slip = new Float32Array(W); for (let x = 0; x < W; x++) { const u = x - PX; if (o.slipL && u < 3) slip[x] = o.slipL * (1 - u / 3); if (o.slipR && u > n - 4) slip[x] = o.slipR * (1 - (n - 1 - u) / 3); }
        const col = (x) => Math.floor(x);
        const topAt = (x) => { const c = col(x); if (c < 0 || c >= W || isNaN(ts[c])) return null; const f = x - c - 0.5, nb = f < 0 ? c - 1 : c + 1;
            /* at a run's end the surface comes down to meet its host over half a column, so it rounds off */
            if (nb < 0 || nb >= W || isNaN(ts[nb])) return ts[c] + Math.max(0, Math.abs(f) - 0.1) * h[c] * 1.4; return ts[c] + (ts[nb] - ts[c]) * Math.abs(f); };
        const botAt = (x) => { const c = col(x); return e[c] + 2 + slip[c]; };
        const slopeAt = (x) => { const c = col(x), a0 = Math.max(0, c - 3), a1 = Math.min(W - 1, c + 3); let l = c, r = c; while (l > a0 && !isNaN(ts[l - 1])) l--; while (r < a1 && !isNaN(ts[r + 1])) r++; return r > l ? (ts[r] - ts[l]) / (r - l) : 0; };
        const seAt = (x) => e[col(x)];
        const cv = softPaint(W, H, topAt, botAt, slopeAt, seAt);
        /* a glint or two above it, as before */
        if (o.sparkles !== false) { const ctx = cv.getContext("2d"), k = cv.__k; for (let i = 0, m = Math.max(1, Math.round(n / 170)); i < m; i++) {
            const x = PX + 10 + Math.floor(rnd() * Math.max(1, n - 20)); if (isNaN(ts[x])) continue; const y = ts[x] - 3 - Math.floor(rnd() * 2); if (y < 1) continue;
            ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fillRect(x * k, y * k, k, k); if (rnd() < 0.5) { ctx.fillStyle = "rgba(205,234,255,0.7)"; ctx.fillRect((x - 1) * k, y * k, k, k); ctx.fillRect((x + 1) * k, y * k, k, k); ctx.fillRect(x * k, (y - 1) * k, k, k); ctx.fillRect(x * k, (y + 1) * k, k, k); } } }
        return { canvas: cv, ox: PX, oy: TOPROOM };
    }

    // The top edge of a rounded box, column by column (0 on the straight).
    function boxTop(w, r) {
        const p = [];
        for (let x = 0; x < w; x++) {
            const cx = x + 0.5; let d = 0;
            if (cx < r) d = r - cx; else if (cx > w - r) d = cx - (w - r);
            p.push(r - Math.sqrt(Math.max(0, r * r - d * d)));
        }
        return p;
    }

    /* ---------- SNOW CAP ----------
       profile[x] is where the surface is in column x (0 = the host's top,
       null = nothing to sit on). "box" tapers the drift over each end and
       keeps a one-pixel lining all the way round the corner, which is the
       curl; "text" lets snow lie only where an outline's top is near flat
       (a 2:1 isometric roof holds it, anything steeper sheds it).

       The variety knobs, so a list of rows never reads as one stamp:
         tilt     -1..1  blown towards one end
         bare     [{at, w}] scoured patches where the edge shows through
         slipL/R  a clump slid over that corner, hanging down the side
         clamp    [{x0, x1, max}] kept low where something sits on the edge */
    function snowCap(profile, o) {
        const rnd = prng(o.seed);
        const n = profile.length, PX = 3;
        const lowest = Math.min(0, ...profile.filter((v) => v != null));
        /* And room for a surface that starts below the host's top (26 Oct
           2026): the landing page's title inks eight pixels down, and its
           snow was drawn off the foot of the canvas, all but a stray dab. */
        const deepest = Math.ceil(Math.max(0, ...profile.filter((v) => v != null)));
        const TOPROOM = Math.ceil(o.depth * 1.9) + 6 - lowest;
        const slip = Math.max(o.slipL || 0, o.slipR || 0);
        const W = n + PX * 2, H = TOPROOM + deepest + 4 + (o.mode === "box" ? Math.ceil(o.radius || 0) : 0) + slip;
        const edge = (x) => { const v = profile[x - PX]; return v == null ? null : TOPROOM + v; };

        /* Swells measured in pixels, not fractions, so a wide window is not a
           stretched narrow one. The shortest is a ripple only: at its old
           size it rounded into one-pixel nubs all along the top (the owner's,
           26 Oct: "a bit rough/jagged, which should be smoother"). */
        const waves = [
            { wl: 150 + rnd() * 140, a: 0.9 + rnd() * 0.7, ph: rnd() * 6.3 },
            { wl: 44 + rnd() * 36,   a: 0.6 + rnd() * 0.5, ph: rnd() * 6.3 },
            { wl: 13 + rnd() * 9,    a: 0.12 + rnd() * 0.12, ph: rnd() * 6.3 }
        ];
        // Drifts where the wind piled it, and thin spots it scoured.
        const mounds = [];
        for (let i = 0, m = Math.max(1, Math.round(n / 160)); i < m; i++)
            mounds.push({ at: n * (0.1 + rnd() * 0.8), w: 12 + rnd() * 34, h: o.depth * (0.3 + rnd() * 0.5) });
        for (let i = 0, m = Math.round(n / 260); i < m; i++)
            mounds.push({ at: n * (0.15 + rnd() * 0.7), w: 8 + rnd() * 16, h: -o.depth * (0.3 + rnd() * 0.3) });
        for (const m of o.drifts || []) mounds.push(m);

        const ok = new Array(n).fill(true);
        if (o.mode === "text") {
            for (let x = 0; x < n; x++) {
                const a = profile[x - 1], b = profile[x], c = profile[x + 1];
                if (b == null || a == null || c == null) { ok[x] = false; continue; }
                ok[x] = Math.abs(c - a) / 2 < 0.6;
            }
        }
        for (const b of o.bare || []) for (let x = Math.max(0, Math.round(b.at - b.w / 2)); x < Math.min(n, b.at + b.w / 2); x++) ok[x] = false;
        // Runs shorter than 6 columns (an apex, a point) cannot hold a drift.
        if (o.mode === "text" || (o.bare && o.bare.length)) for (let x = 0; x < n;) {
            if (!ok[x]) { x++; continue; }
            let e = x; while (e + 1 < n && ok[e + 1]) e++;
            if (e - x + 1 < 6) for (let k = x; k <= e; k++) ok[k] = false;
            x = e + 1;
        }
        const runEnds = new Array(n).fill(9999), runLen = new Array(n).fill(9999);
        for (let x = 0; x < n;) {
            if (!ok[x]) { x++; continue; }
            let e = x; while (e + 1 < n && ok[e + 1]) e++;
            for (let k = x; k <= e; k++) { runEnds[k] = Math.min(k - x, e - k); runLen[k] = e - x + 1; }
            x = e + 1;
        }

        const depth = new Array(W).fill(0), hf = new Float32Array(W);      // hf: the depth before it is rounded, for the soft drawing
        const T = o.mode === "box" ? Math.max(14, (o.radius || 0) * 2.2) : 3.5;
        const raw = new Array(n).fill(null);
        for (let x = 0; x < n; x++) {
            if (!ok[x] || profile[x] == null) continue;
            let h = o.depth;
            for (const wv of waves) h += wv.a * (o.depth / 3.6) * Math.sin(x / wv.wl * Math.PI * 2 + wv.ph);
            for (const m of mounds) h += m.h * Math.exp(-Math.pow((x - m.at) / m.w, 2));
            if (o.tilt) h *= 1 + o.tilt * (x / n - 0.5) * 1.3;
            raw[x] = h;
        }
        /* Never a wall of it. A drift too tall is SQUASHED to fit, all of it
           by the same amount, so it keeps its shape: cut off at the cap, a
           big one was a flat plateau with a straight ramp down from it. */
        const cap = o.depth * (o.maxMul || 1.6), peak = Math.max(0, ...raw.filter((v) => v != null));
        const squash = peak > cap ? (cap - o.depth) / Math.max(1e-6, peak - o.depth) : 1;
        for (let x = 0; x < n; x++) {
            if (raw[x] == null) continue;
            let h = raw[x] > o.depth ? o.depth + (raw[x] - o.depth) * squash : raw[x];
            // And a narrow top holds only a dab, rounded off where it meets that limit.
            if (o.mode === "text") h = smin(h, runLen[x] / 3, 1.5);
            for (const c of o.clamp || []) {
                const d = x < c.x0 ? c.x0 - x : x > c.x1 ? x - c.x1 : 0;
                h = Math.min(h, c.max + d * 0.5);
                if (c.min != null) h = Math.max(h, c.min - d * 0.5);
            }
            /* How it ends. Over a box's corner, the long taper into the curl.
               At a bare patch, thinning away over ten columns (four was a
               cliff). On a letter, a PILLOW: the end rounded like a quarter
               circle, so a cap on a letter is a cushion, not a trapezoid. */
            let ends = o.mode === "box" ? Math.min(smooth((x + 1) / T), smooth((n - x) / T)) : 1;
            if (o.mode === "text") {
                const R = Math.max(2.5, Math.min(h * 1.3, runLen[x] / 2)), k = runEnds[x] + 0.5;
                if (k < R) ends = Math.sqrt(1 - Math.pow((R - k) / R, 2));
            } else if (o.bare && o.bare.length) ends = Math.min(ends, smooth((runEnds[x] + 1) / 10));
            h = 1 + (h - 1) * ends;
            depth[x + PX] = Math.max(1, Math.round(h)); hf[x + PX] = Math.max(1, h);
        }
        /* A column or two standing a pixel proud of (or sunk below) level
           neighbours is a nub, not a shape: levelled. */
        for (let pass = 0; pass < 2; pass++) for (let x = 1; x < W - 1; x++) {
            if (!depth[x]) continue;
            let e = x; while (e + 1 < W && depth[e + 1] === depth[x]) e++;
            const a = depth[x - 1], b = depth[e + 1];
            if (e - x < 2 && a && a === b && Math.abs(depth[x] - a) === 1) for (let k = x; k <= e; k++) depth[k] = a;
            x = e;
        }
        for (let pass = 0; pass < 3; pass++) for (let x = 1; x < W; x++) {
            if (depth[x] - depth[x - 1] > 2 && depth[x - 1] > 0) depth[x] = depth[x - 1] + 2;
            if (depth[x - 1] - depth[x] > 2 && depth[x] > 0) depth[x - 1] = depth[x] + 2;
        }

        if (SOFT) return softCap({ W, H, PX, n, hf, edge, o, rnd, TOPROOM });
        const g = Grid(W, H);
        const top = new Array(W).fill(null), bot = new Array(W).fill(null);
        const isSnow = new Set();
        const mark = (x, y) => { if (x >= 0 && x < W && y >= 0 && y < H) isSnow.add(y * W + x); };
        for (let x = 0; x < W; x++) {
            if (!depth[x]) continue;
            const e = Math.round(edge(x));
            const t = e - depth[x]; top[x] = t;
            // A slipped clump: the outermost columns hang further down the side.
            const u = x - PX;
            let b = e + 1;
            if (o.slipL && u < 3) b += Math.round(o.slipL * (1 - u / 3));
            if (o.slipR && u > n - 4) b += Math.round(o.slipR * (1 - (n - 1 - u) / 3));
            bot[x] = b;
            for (let y = Math.max(0, t); y <= b; y++) mark(x, y);
        }
        // Text: a pixel of cornice over each run's ends, hanging past the letter.
        if (o.mode === "text") for (let x = 0; x < W; x++) {
            if (!depth[x]) continue;
            for (const dx of [-1, 1]) {
                const nx = x + dx;
                if (depth[nx]) continue;
                const e = Math.round(edge(x));
                for (let y = top[x] + 1; y <= e; y++) mark(nx, y);
                if (top[nx] == null) top[nx] = top[x] + 1;
            }
        }
        const S_ = (x, y) => isSnow.has(y * W + x);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const ex = edge(x), e = ex == null ? 999 : Math.round(ex);
            if (S_(x, y)) {
                const t = top[x];
                let c = "B";
                if (y === t) c = "K";
                else if (y === t + 1 && !S_(x - 1, y - 1)) c = "K";
                if (c === "B" && !S_(x + 1, y) && y > t) c = "S";
                if (c === "B" && ((x * 7 + y * 13 + o.seed) % 23 === 0)) c = "K";
                if (y === e - 1 && c === "B") c = "S";
                if (y >= e) c = "S";
                if (c === "S" && y >= e && !S_(x + 1, y)) c = "D";
                if (y > e + 1) c = S_(x + 1, y) ? "B" : "S";            // the slipped clump's face
                if (y === bot[x] && y > e + 1) c = "D";
                g.set(x, y, c);
            } else if (S_(x, y + 1) || S_(x - 1, y) || S_(x + 1, y) || S_(x, y - 1)) {
                const hang = (S_(x - 1, y) || S_(x + 1, y) || S_(x, y - 1)) && y > e + 1;
                if (y < e || hang) g.set(x, y, "O");
            }
        }
        if (o.sparkles !== false) for (let i = 0, m = Math.max(1, Math.round(n / 170)); i < m; i++) {
            const x = PX + 10 + Math.floor(rnd() * Math.max(1, n - 20));
            if (top[x] == null) continue;
            const y = top[x] - 3 - Math.floor(rnd() * 2);
            if (y < 1) continue;
            const arms = rnd() < 0.5 ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]];
            for (const [ax, ay] of arms) if (!g.get(x + ax, y + ay)) g.set(x + ax, y + ay, ax || ay ? "T" : "K");
        }
        return { canvas: g.canvas(), ox: PX, oy: TOPROOM };
    }

    /* ---------- ICICLES ----------
       tools/ff-icicles.js for any width: a rim of melt-water ice, then
       icicles walked along the edge in uneven clusters, long ones crowded by
       short, one to three pixels thick, lit from the left, a drop forming
       under a few, small ones on the corners. maxLen scales it; gap spaces
       it; side (-1/1) crowds it towards one end. */
    function icicles(w, r, o) {
        const rnd = prng(o.seed);
        const k = (o.maxLen || 16) / 16;
        const PX = 3, EDGE = 2, H = Math.ceil((o.maxLen || 16) + 6);
        const W = w + PX * 2;
        const g = Grid(W, H);
        const edgeAt = (x) => {
            const cx = x - PX + 0.5;
            if (cx < 0 || cx > w) return null;
            let d = 0;
            if (cx < r) d = r - cx; else if (cx > w - r) d = cx - (w - r);
            return Math.round(EDGE - (r - Math.sqrt(Math.max(0, r * r - d * d))));
        };
        const rimBottom = new Array(W).fill(null);
        let rimDepth = 1;
        for (let x = 0; x < W; x++) {
            const e = edgeAt(x); if (e === null) continue;
            if (rnd() < 0.22) rimDepth = rimDepth === 1 ? 2 : 1;
            const inCorner = x - PX < r - 1 || x - PX > w - r;
            const depth = inCorner || o.thinRim ? 1 : rimDepth;
            g.set(x, e - 1, "K");
            for (let j = 0; j < depth; j++) g.set(x, e + j, j === 0 ? "I" : "J");
            rimBottom[x] = e + depth;
        }
        const list = [];
        let x = PX + Math.max(3, Math.round(r * 0.4));
        const end = PX + w - Math.max(3, Math.round(r * 0.4));
        const gap = o.gap || 1;
        while (x < end) {
            const u = (x - PX) / w;
            const crowd = o.side ? (o.side > 0 ? 0.35 + u * 1.3 : 1.65 - u * 1.3) : 1;
            const corner = x - PX < r || x - PX > w - r - 1;
            const q = rnd();
            let len = q < 0.5 ? 2 + Math.floor(rnd() * 4) : q < 0.84 ? 6 + Math.floor(rnd() * 4) : 10 + Math.floor(rnd() * 7);
            len = Math.max(2, Math.round(len * k * Math.min(1.25, crowd)));
            if (corner) len = Math.min(len, 2 + Math.floor(rnd() * 3));
            const width = len >= 10 ? 3 : len >= 5 ? 2 : 1;
            list.push({ x, len, width, bead: len >= 7 && rnd() < 0.35 });
            const g2 = gap / Math.max(0.35, crowd);
            if (len >= 8 && rnd() < 0.7) {
                const nx = x + width + 1;
                if (nx < end) list.push({ x: nx, len: Math.max(2, Math.round((2 + Math.floor(rnd() * 4)) * Math.max(0.6, k))), width: 1, bead: false });
                x = nx + 2 + Math.floor(rnd() * 4 * g2);
            } else x += width + 1 + Math.floor(rnd() * (q < 0.5 ? 6 : 8) * g2);
            if (rnd() < 0.08) x += Math.floor(6 + rnd() * 14 * g2);
        }
        for (const ic of list) {
            const t = Math.max(...Array.from({ length: ic.width }, (_, i) => rimBottom[ic.x + i] || 0));
            if (!t) continue;
            for (let j = 0; j < ic.len; j++) {
                const ww = Math.max(1, Math.round(ic.width * Math.pow(1 - j / ic.len, 0.75)));
                const x0 = ic.x + Math.floor((ic.width - ww) / 2);
                for (let i = 0; i < ww; i++) {
                    let c = "I";
                    if (ww >= 2 && i === 0) c = "K";
                    if (ww >= 2 && i === ww - 1) c = "J";
                    if (ww === 1) c = j < ic.len - 1 ? "J" : "T";
                    g.set(x0 + i, t + j, c);
                }
            }
            if (ic.bead) g.set(ic.x + Math.floor((ic.width - 1) / 2), t + ic.len + 1, "P");
        }
        const isIce = (c) => c && c !== "O" && c !== "P";
        for (let y = EDGE; y < H; y++) for (let xx = 0; xx < W; xx++) {
            if (g.get(xx, y)) continue;
            const e = edgeAt(xx);
            if (e !== null && y < (rimBottom[xx] || e)) continue;
            const near = [[-1, 0], [1, 0], [0, -1]].some(([dx, dy]) => {
                const c = g.get(xx + dx, y + dy); if (!isIce(c)) return false;
                const rb = rimBottom[xx + dx]; return rb !== null && y + dy >= rb;
            });
            if (near) g.set(xx, y, "O");
        }
        return { canvas: g.canvas(), ox: PX, oy: EDGE };
    }

    /* ---------- SNOW PILED IN A PANE'S BOTTOM CORNER (a thumbnail) ----------
       A bank, not a wedge: level against the frame, rounding over, and
       running out in a long soft tail (half a cosine, eased by a seeded
       lean), so its steps come evenly. It was a straight slope with a wobble
       on it, which drew as a ragged staircase. */
    function paneSnow(w, h, seed, corner) {
        const rnd = prng(seed);
        if (SOFT) {
            /* the same bank, soft: its surface the continuous curve, resting on the picture's bottom */
            const right = corner === "br", lean = 0.75 + rnd() * 0.5, hh = Math.min(h - 0.6, w * 0.4);
            const bank = (x) => { const u = clamp01(right ? (w - x) / w : x / w); return hh * (0.5 + 0.5 * Math.cos(Math.PI * Math.pow(u, lean))); };
            const topAt = (x) => { const v = bank(x); return v < 0.35 ? null : h - v; };
            return softPaint(w, h, topAt, () => h + 1, (x) => (bank(x + 0.5) - bank(x - 0.5)) * -1, () => h + 3);      // white to the picture's edge: the cool band left a small bank only a crest
        }
        const g = Grid(w, h);
        const right = corner === "br";
        const lean = 0.75 + rnd() * 0.5;
        // No taller than four tenths of its length: a steeper bank only steps one pixel over, one down.
        const hh = Math.min(h - 0.6, w * 0.4);
        const top = [];
        for (let i = 0; i < w; i++) {
            const u = right ? (w - 1 - i) / (w - 1) : i / (w - 1);
            top.push(Math.round(hh * (0.5 + 0.5 * Math.cos(Math.PI * Math.pow(u, lean)))));
        }
        for (let x = 0; x < w; x++) {
            if (top[x] < 1) continue;
            const t = h - top[x];
            for (let y = t; y < h; y++) g.set(x, y, y === t ? "K" : y > h - 3 ? "S" : ((x * 7 + y * 11 + seed) % 19 === 0 ? "K" : "B"));
        }
        outline(g, () => Object.assign(C.O.slice(), { outline: true }));
        return g.canvas();
    }

    /* ---------- SANTA HATS ----------
       Built the way a pixel artist would shade one, not pasted:
         the cone is a tube swept along a curve that rises off the brim and
         flops over to one side, each pixel lit by which way it faces (light
         from the top left), the flopped tip drawn in front of the cone with
         a crease where it folds over;
         the fur is TUFTS: two staggered rows of little round clumps along
         the brim, each one shaded as a ball of its own, so the band has a
         lumpy top and bottom edge rather than being a strip, and the
         pompom is a cluster of the same;
         a selective outline (dark wine against the red, cool grey against
         the fur) and a soft shadow line under the brim to sit it on the
         head. */
    function santaHat(o) {
        const rnd = prng(o.seed || 7);
        const brim = o.brim, hh = o.height, lean = o.lean, tilt = o.tilt || 0;
        const pad = 6;
        const W = brim + Math.abs(lean) + pad * 2 + 4, H = hh + 14;
        const g = Grid(W, H);
        const bx0 = pad + (lean < 0 ? -lean : 0), by = H - 7;       // the brim's left end, its centreline
        const brimY = (x) => by + tilt * ((x - bx0) / brim - 0.5);
        const L = [-0.62, -0.78];                                      // light from the top left

        const RED = { h: [255, 128, 136], r: [236, 72, 88], R: [204, 36, 58], d: [150, 18, 42], D: [96, 10, 30] };
        const FUR = { W: [255, 255, 255], w: [236, 242, 247], s: [204, 216, 228], S: [160, 176, 194] };

        // The cone: a quadratic curve from the brim's middle, up, and over.
        const cx = bx0 + brim / 2, cy = brimY(cx) - 1;
        const P0 = [cx, cy], P1 = [cx + lean * 0.2, cy - hh * 1.45], P2 = [cx + lean, cy - hh * 0.72];
        const B = (t) => [(1 - t) * (1 - t) * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0], (1 - t) * (1 - t) * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1]];
        const rad = (t) => (brim / 2 - 2.2) * Math.pow(1 - t, 1.25) + 0.8;
        const tOf = new Map();
        for (let i = 0; i <= 200; i++) {
            const t = i / 200, [px, py] = B(t), r = rad(t);
            for (let y = Math.floor(py - r - 1); y <= py + r + 1; y++) for (let x = Math.floor(px - r - 1); x <= px + r + 1; x++) {
                const dx = x + 0.5 - px, dy = y + 0.5 - py, d = Math.hypot(dx, dy);
                if (d > r) continue;
                // Nothing of the cone below the fur's middle: the brim hides its foot.
                if (y + 0.5 > brimY(x + 0.5) - 0.5) continue;
                const key = y * W + x;
                const prev = tOf.get(key);
                // The later part of the curve is the flopped tip, which hangs in front.
                if (!prev || t > prev.t) tOf.set(key, { t, n: [dx / r, dy / r] });
            }
        }
        for (const [key, v] of tOf) {
            const x = key % W, y = (key - x) / W;
            const lit = v.n[0] * L[0] + v.n[1] * L[1];
            let c = lit > 0.62 ? "h" : lit > 0.22 ? "r" : lit > -0.3 ? "R" : lit > -0.72 ? "d" : "D";
            g.set(x, y, RED[c].concat([255]));
            v.c = c;
        }
        // The crease where the tip folds over the cone, and its shadow.
        for (const [key, v] of tOf) {
            const x = key % W, y = (key - x) / W;
            for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
                const nb = tOf.get((y + b) * W + (x + a));
                if (nb && v.t - nb.t > 0.28 && b >= 0) { g.set(x + a, y + b, RED.D.concat([255])); }
            }
        }

        // Fur: tufts in two staggered rows, each a little shaded ball.
        const tufts = [];
        const step = 2.3;
        /* furLeft: the band runs that many pixels further left than the
           cone's foot (the owner's, of the peeking rat's: "extend to the left
           a couple of pixels more"). The end tufts are kept low and round,
           and get no extra tuft on top, so a band's corner is a soft curl
           rather than a lump sticking up. */
        const L0 = bx0 - 0.5 - (o.furLeft || 0), L1 = bx0 + brim + 0.5;
        for (let x = L0; x <= L1; x += step) {
            const end = x - L0 < 1.5 || L1 - x < step;
            tufts.push({ x: x + (end ? 0 : (rnd() - 0.5) * 0.7), y: brimY(x) - (end ? 1.0 : 1.7 + (rnd() - 0.5) * 1.6), r: end ? 1.7 : 1.6 + rnd() * 0.8, back: true });
            if (!end && rnd() < 0.35) tufts.push({ x: x + 1.2, y: brimY(x) - 3.2 + rnd() * 0.6, r: 1.1 + rnd() * 0.3, back: true });
        }
        for (let x = bx0 + 0.7 - (o.furLeft || 0), i = 0; x <= bx0 + brim - 0.2; x += step, i++) {
            tufts.push({ x: x + (rnd() - 0.5) * 0.7, y: brimY(x) + 0.9 + (rnd() - 0.5) * 1.4, r: 1.9 + rnd() * 0.9, back: false });
        }
        // The pompom: a fat middle and smaller clumps round it.
        const [tx, ty] = B(1);
        const pom = { x: tx + (lean >= 0 ? 0.8 : -0.8), y: ty + 2.2 };
        tufts.push({ x: pom.x, y: pom.y, r: 3.0, pom: true });
        for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2 + rnd() * 0.5;
            tufts.push({ x: pom.x + Math.cos(a) * 2.3, y: pom.y + Math.sin(a) * 2.3, r: 1.5 + rnd() * 0.4, pom: true, front: Math.sin(a) > 0.2 });
        }
        const order = tufts.filter((t) => t.back).concat(tufts.filter((t) => !t.back && !t.pom), tufts.filter((t) => t.pom && !t.front), tufts.filter((t) => t.pom && t.front));
        const furAt = new Set();
        for (const t of order) {
            for (let y = Math.floor(t.y - t.r - 1); y <= t.y + t.r + 1; y++) for (let x = Math.floor(t.x - t.r - 1); x <= t.x + t.r + 1; x++) {
                const dx = x + 0.5 - t.x, dy = y + 0.5 - t.y, d = Math.hypot(dx, dy);
                if (d > t.r) continue;
                const lit = (dx * L[0] + dy * L[1]) / t.r;
                // Lighter overall on the pompom and the front row, which catch the light.
                const lift = t.back ? -0.25 : t.pom ? 0.1 : 0;
                const v = lit + lift;
                const c = v > 0.28 ? "W" : v > -0.18 ? "w" : v > -0.6 ? "s" : "S";
                g.set(x, y, FUR[c].concat([255]));
                furAt.add(y * W + x);
            }
        }
        // Red just above the fur sits in its shadow.
        for (const key of furAt) {
            const x = key % W, y = (key - x) / W;
            const up = (y - 1) * W + x;
            if (tOf.has(up) && !furAt.has(up)) {
                const c = tOf.get(up).c;
                g.set(x, y - 1, RED[c === "h" ? "R" : c === "r" ? "d" : "D"].concat([255]));
            }
        }
        // Selective outline: wine against red, cool grey against the fur.
        const isFur = (x, y) => furAt.has(y * W + x);
        const fills = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g.get(x, y)) fills.push(y * W + x);
        const filled = new Set(fills);
        const outl = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (filled.has(y * W + x)) continue;
            let fur = false, red = false;
            for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                if (!filled.has((y + b) * W + (x + a))) continue;
                if (isFur(x + a, y + b)) fur = true; else red = true;
            }
            if (red) outl.push([x, y, [58, 8, 20, 255]]);
            else if (fur) outl.push([x, y, [82, 92, 108, 255]]);
        }
        outl.forEach(([x, y, c]) => g.set(x, y, c));
        // A soft shadow line under the brim, on the head.
        for (let x = 0; x < W; x++) {
            let lowest = -1;
            for (let y = H - 1; y >= 0; y--) if (isFur(x, y)) { lowest = y; break; }
            if (lowest < 0) continue;
            const y = lowest + 2;
            if (!g.get(x, y)) g.set(x, y, [0, 0, 0, 70]);
        }
        const cv = g.canvas();
        cv.brimLeft = bx0; cv.brimY = by;
        return cv;
    }

    /* ---------- FESTOON LIGHTS: C9 bulbs on a sagging flex ----------
       Each bulb breathes on its own cycle (three to five and a half seconds),
       from full down to about a fifth and back, and a swell rolls along the
       string every nine seconds, so the whole thing is plainly alive without
       ever blinking. (Five to nine seconds between a half and full was the
       first go, and the owner's verdict was "basically not visible".) Two layers: the pixel bulbs and their dithered
       halo, and under them a soft ambient pool of each bulb's colour that
       spills onto the bottom of the top bar and the page below it. */
    const BULBS = [
        { lit: [255, 74, 90], dark: [150, 22, 40], hi: [255, 196, 200] },
        { lit: [255, 206, 70], dark: [168, 116, 20], hi: [255, 245, 200] },
        { lit: [82, 214, 106], dark: [24, 112, 48], hi: [208, 250, 214] },
        { lit: [90, 184, 255], dark: [26, 90, 170], hi: [214, 238, 255] },
        { lit: [255, 140, 56], dark: [160, 66, 14], hi: [255, 222, 190] }
    ];
    function festoon(w, seed) {
        const rnd = prng(seed);
        const H = 30;
        const anchors = [0];
        while (anchors[anchors.length - 1] < w) anchors.push(anchors[anchors.length - 1] + 110 + Math.floor(rnd() * 70));
        const wireY = new Array(w).fill(0);
        for (let a = 0; a < anchors.length - 1; a++) {
            const x0 = anchors[a], x1 = anchors[a + 1], sag = 6 + rnd() * 5;
            for (let x = x0; x < Math.min(x1, w); x++) { const t = (x - x0) / (x1 - x0); wireY[x] = 2 + sag * 4 * t * (1 - t); }
        }
        const bulbs = [];
        let ci = Math.floor(rnd() * 5);
        for (let a = 0; a < anchors.length - 1; a++) {
            const x0 = anchors[a], x1 = anchors[a + 1];
            const count = Math.max(3, Math.round((x1 - x0) / 26));
            for (let i = 1; i < count; i++) {
                const x = Math.round(x0 + (x1 - x0) * i / count + (rnd() - 0.5) * 3);
                if (x < 3 || x > w - 4) continue;
                bulbs.push({ x, y: Math.round(wireY[x]), c: BULBS[ci % 5], tilt: Math.round((rnd() - 0.5) * 1.2), phase: rnd(), period: 3 + rnd() * 2.5 });
                ci++;
            }
        }
        const mix = (a, b, t) => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
        // The level of each bulb at time t (seconds): 0.55..1, never off.
        const level = (b, t) => {
            if (t == null) return 1;
            // Eased so each bulb lingers near full and dips briefly, rather than sitting at half.
            const own = Math.pow(0.5 + 0.5 * Math.sin((t / b.period + b.phase) * Math.PI * 2), 0.7);
            const swell = 0.5 + 0.5 * Math.sin((t / 9 - b.x / 300) * Math.PI * 2);
            return 0.18 + 0.82 * (0.6 * own + 0.4 * swell);
        };
        // One pixel buffer and one canvas for the life of the string, filled afresh each paint.
        const buf = document.createElement("canvas"); buf.width = w; buf.height = H;
        const bctx = buf.getContext("2d");
        const img = bctx.createImageData(w, H), u32 = new Uint32Array(img.data.buffer);
        const g = {
            get: (x, y) => (x >= 0 && x < w && y >= 0 && y < H ? u32[y * w + x] !== 0 : false),
            set: (x, y, c) => {
                if (x < 0 || x >= w || y < 0 || y >= H) return;
                u32[y * w + x] = ((c.length > 3 ? c[3] : 255) << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
            }
        };
        function draw(ctx, t) {
            const began = performance.now();
            u32.fill(0);
            const WIRE = [30, 58, 34], WIRE_HI = [62, 106, 66];
            const lv = bulbs.map((b) => level(b, t));
            bulbs.forEach((b, i) => {
                const cx = b.x + b.tilt, cy = b.y + 6, L = lv[i];
                for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
                    const d = Math.hypot(dx, dy * 1.1);
                    if (d > 6.2 || d < 1.5) continue;
                    if (d > 3.8 && ((cx + dx + cy + dy) & 1)) continue;
                    const a = Math.round((d > 3.8 ? 50 : 90) * L);
                    if (!g.get(cx + dx, cy + dy)) g.set(cx + dx, cy + dy, [...b.c.lit, a]);
                }
            });
            for (let x = 0; x < w; x++) {
                const y = Math.round(wireY[x]), yp = x ? Math.round(wireY[x - 1]) : y;
                for (let yy = Math.min(y, yp); yy <= Math.max(y, yp); yy++) g.set(x, yy, WIRE);
                if (x % 4 === 0) g.set(x, y - 1, WIRE_HI);
            }
            for (const a of anchors) if (a < w) { g.set(a, 0, [150, 160, 170]); g.set(a, 1, [110, 120, 130]); g.set(a + 1, 1, [150, 160, 170]); }
            bulbs.forEach((b, i) => {
                const L = lv[i], c = b.c, x = b.x, y = b.y, cx = x + b.tilt;
                const SOCK = [22, 66, 34], SOCK_HI = [62, 120, 70];
                g.set(x, y + 1, SOCK); g.set(cx - 1, y + 2, SOCK_HI); g.set(cx, y + 2, SOCK_HI); g.set(cx + 1, y + 2, SOCK);
                const body = mix(c.dark, c.lit, L), edge = mix(mix(c.dark, [0, 0, 0], 0.35), c.dark, L);
                const rows = [[3, -1, 1], [4, -2, 2], [5, -2, 2], [6, -2, 2], [7, -1, 1], [8, 0, 0]];
                for (const [dy, a, b2] of rows) for (let dx = a; dx <= b2; dx++) g.set(cx + dx, y + dy, body);
                for (const [dx, dy] of [[2, 4], [2, 5], [2, 6], [1, 7], [0, 8]]) g.set(cx + dx, y + dy, edge);
                const hi = mix(body, c.hi, L);
                for (const [dx, dy] of [[-1, 3], [0, 3], [-2, 4], [-2, 5]]) g.set(cx + dx, y + dy, hi);
                g.set(cx - 1, y + 4, mix(hi, [255, 255, 255], L));
            });
            bctx.putImageData(img, 0, 0);
            ctx.clearRect(0, 0, w, H);
            ctx.drawImage(buf, 0, 0);
            cost.lights = cost.lights * 0.9 + (performance.now() - began) * 0.1;
        }
        // The ambient pool: soft, so it reads as light rather than as pixels.
        const AH = 84, AT = 14;   // its height, and how far it reaches up into the bar
        function ambient(ctx, t) {
            ctx.clearRect(0, 0, w, AH);
            ctx.globalCompositeOperation = "lighter";
            bulbs.forEach((b) => {
                const L = level(b, t);
                const x = b.x + 0.5, y = AT + b.y + 6;
                const R = 40, gr = ctx.createRadialGradient(x, y, 0, x, y, R);
                const [r, g2, bl] = b.c.lit;
                gr.addColorStop(0, `rgba(${r},${g2},${bl},${0.36 * L})`);
                gr.addColorStop(0.35, `rgba(${r},${g2},${bl},${0.13 * L})`);
                gr.addColorStop(0.7, `rgba(${r},${g2},${bl},${0.04 * L})`);
                gr.addColorStop(1, `rgba(${r},${g2},${bl},0)`);
                ctx.fillStyle = gr;
                ctx.fillRect(x - R, y - R, R * 2, R * 2);
            });
            ctx.globalCompositeOperation = "source-over";
        }
        return { draw, ambient, H, AH, AT };
    }

    /* A SPRIG OF HOLLY, pinned to the corner of the M (the owner's: "better
       quality, and have it overlap the 'maze rats' title so it's pinned to
       the top left of the M"). Three leaves fanning out from one point, each
       the true holly shape: scalloped between sharp points, folded along a
       pale midrib, the half that faces the light lit and the other in shade.
       Three glossy berries sit on the point where the leaves meet, which is
       the pin: cv.pinX/pinY say where it is in the canvas. */
    function holly() {
        const W = 26, H = 22, PX = 13, PY = 12;      // the canvas, and the pin
        const g = Grid(W, H);
        const LIT = { h: [176, 236, 150], l: [86, 182, 90], m: [44, 140, 64] };
        const SHADE = { m: [30, 106, 50], d: [18, 74, 36] };
        const RIB = [196, 226, 132], RIB_S = [96, 150, 70];
        const leaves = [
            { tx: -13, ty: -4, w: 4.6, k: 3 },        // out to the left
            { tx: 10, ty: -6, w: 3.9, k: 2.5 },       // up and right, over the M
            { tx: -8, ty: 7, w: 3.3, k: 2 }           // a small one, down and left
        ];
        const owner = new Map();
        leaves.forEach((lf, li) => {
            const len = Math.hypot(lf.tx, lf.ty), ax = lf.tx / len, ay = lf.ty / len;
            const nx = -ay, ny = ax;                                   // across the leaf
            // Which half faces the light (from the top left).
            const litSide = (nx * -0.6 + ny * -0.8) > 0 ? 1 : -1;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                const dx = x + 0.5 - PX, dy = y + 0.5 - PY;
                const u = (dx * ax + dy * ay) / len, v = dx * nx + dy * ny;
                if (u < 0.08 || u > 1) continue;
                let hw = lf.w * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), 0.7);
                // Scallops between the points: full width at each point, dipping between.
                const s = (u * lf.k + (v > 0 ? 0.5 : 0)) % 1;
                hw *= 0.48 + 0.52 * Math.pow(Math.abs(1 - 2 * s), 1.3);
                if (Math.abs(v) > hw) continue;
                const side = v * litSide >= 0 ? "lit" : "shade";
                let c;
                if (Math.abs(v) < 0.55) c = side === "lit" ? RIB : RIB_S;
                else if (side === "lit") c = Math.abs(v) < hw * 0.55 ? LIT.l : Math.abs(v) > hw - 0.9 ? LIT.m : LIT.l;
                else c = Math.abs(v) > hw - 0.9 ? SHADE.d : SHADE.m;
                // A glint along the lit half, near the rib, two-thirds of the way out.
                if (side === "lit" && Math.abs(v) >= 0.55 && Math.abs(v) < 1.6 && u > 0.35 && u < 0.7) c = LIT.h;
                const key = y * W + x;
                if (!owner.has(key) || li < owner.get(key)) { owner.set(key, li); g.set(x, y, c); }
            }
        });
        // The berries, on the pin: a dark rim, a lit face and a glint each.
        const BER = { rim: [92, 8, 22], d: [160, 18, 40], m: [214, 40, 58], l: [255, 112, 124], w: [255, 236, 238] };
        for (const [bx, by] of [[PX - 1.6, PY - 0.6], [PX + 1.7, PY - 1.4], [PX + 0.3, PY + 1.9]]) {
            for (let y = Math.floor(by - 3); y <= by + 3; y++) for (let x = Math.floor(bx - 3); x <= bx + 3; x++) {
                const dx = x + 0.5 - bx, dy = y + 0.5 - by, d = Math.hypot(dx, dy);
                if (d > 2.05) continue;
                const lit = (dx * -0.6 + dy * -0.8) / 2;
                g.set(x, y, d > 1.55 ? BER.rim : lit > 0.45 ? BER.l : lit > -0.25 ? BER.m : BER.d);
            }
            g.set(Math.round(bx - 0.9), Math.round(by - 1.1), BER.w);
        }
        outline(g, (c) => Object.assign(c[0] > 150 && c[1] < 120 ? [60, 6, 16] : [10, 34, 16], { outline: true }));
        const cv = g.canvas();
        cv.pinX = PX; cv.pinY = PY;
        return cv;
    }

    // Where a line of text's first letter starts inking, in the element's own box.
    function firstInk(el) {
        const cs = getComputedStyle(el);
        const w = Math.ceil(el.getBoundingClientRect().width), h = Math.ceil(el.getBoundingClientRect().height);
        const cv = document.createElement("canvas"); cv.width = w + 8; cv.height = h + 30;
        const ctx = cv.getContext("2d");
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        try { ctx.letterSpacing = cs.letterSpacing; } catch (e) { /* a pixel out, no more */ }
        const m = ctx.measureText(el.textContent);
        const L = parseFloat(cs.lineHeight) || h, A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent;
        ctx.fillText(el.textContent, 0, (L - (A + D)) / 2 + A + 15);
        const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
        for (let x = 0; x < cv.width; x++) for (let y = 0; y < cv.height; y++)
            if (d[(y * cv.width + x) * 4 + 3] > 140) {
                let top = y; for (let x2 = x; x2 < x + 3; x2++) for (let y2 = 0; y2 < cv.height; y2++) if (d[(y2 * cv.width + x2) * 4 + 3] > 140) { top = Math.min(top, y2); break; }
                return { x, y: top - 15 };
            }
        return { x: 0, y: 0 };
    }

    // =====================================================================
    // PLACING IT, AND TAKING IT AWAY AGAIN
    // =====================================================================
    let on = false;
    const added = new Set();            // every node this file put in the page
    const madeRelative = new Set();     // every host it gave position:relative
    /* Every scrolling box it made a stacking context (1 Dec 2026, the owner's: on an iPhone the snow on the opening view's tiles stayed
       put while the list scrolled under it). A piece has a z-index, and in a scroller that is not a stacking context Safari draws it on a
       layer outside the scroller, which its touch scrolling leaves behind. isolation: isolate on the nearest scroller keeps them together. */
    const madeIsolated = new Set(), scrollerChecked = new WeakSet();
    function isolateScroller(host) {
        if (scrollerChecked.has(host)) return;
        scrollerChecked.add(host);
        for (let el = host.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
            const c = getComputedStyle(el);
            if (!/(auto|scroll)/.test(c.overflowY + " " + c.overflowX)) continue;
            if (c.isolation !== "isolate" && !el.style.isolation) { el.style.isolation = "isolate"; madeIsolated.add(el); }
            return;
        }
    }
    const hosts = new Map();            // host -> { width, draw, pieces }
    const timers = [];
    let ro = null, mo = null, rafId = 0, roTimer = 0, pendingPass = 0;
    const resized = new Set();          // hosts the ResizeObserver reported, redrawn together

    // Raised with the CSS translate property, which moves nothing else and leaves any transform alone.
    const RAT_LEDGE = 5;
    const lifted = new Map();               // element -> { was, by }
    function lift(el, by) {
        if (!lifted.has(el)) lifted.set(el, { was: el.style.translate, by });
        lifted.get(el).by = by;
        el.style.translate = "0 " + (-by) + "px";
    }
    function ensurePositioned(el) {
        if (getComputedStyle(el).position === "static") { el.style.position = "relative"; madeRelative.add(el); }
    }
    function piece(host, canvas, cls, place) {
        const s = document.createElement("span");
        s.className = "xm-piece " + (cls || "");
        s.setAttribute("aria-hidden", "true");
        /* a soft piece is drawn at canvas.__k times its CSS size, and shown smoothed at that size */
        const k = canvas.__k || 1;
        s.style.width = canvas.width / k + "px"; s.style.height = canvas.height / k + "px";
        if (k !== 1) { s.style.backgroundSize = canvas.width / k + "px " + canvas.height / k + "px"; s.style.imageRendering = "auto"; }
        s.style.backgroundImage = "url(" + canvas.toDataURL() + ")";
        // Lengths in pixels; z-index is a plain number ("1px" is not a z-index, and is dropped).
        for (const k in place) s.style[k] = typeof place[k] === "number" && k !== "zIndex" ? place[k] + "px" : String(place[k]);
        host.appendChild(s);
        added.add(s);
        isolateScroller(host);
        return s;
    }
    const radiusOf = (el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    function borders(el) {
        const c = getComputedStyle(el);
        return { t: parseFloat(c.borderTopWidth) || 0, l: parseFloat(c.borderLeftWidth) || 0, b: parseFloat(c.borderBottomWidth) || 0 };
    }

    /* A host is drawn by a function of its width; when the width changes it
       is drawn again, from scratch, so the snow always fits. */
    function host(el, draw) {
        if (hosts.has(el)) return;
        const rec = { width: -1, draw, pieces: [] };
        hosts.set(el, rec);
        redraw(el);
        if (ro) ro.observe(el);
    }
    function redraw(el) {
        const rec = hosts.get(el);
        if (!rec) return;
        const w = Math.round(el.offsetWidth);
        if (w === rec.width) return;
        /* A host flipping between the same two widths is a feedback loop (a
           scrollbar coming and going), not a resize: after three quick
           flips it keeps the snow it has rather than redrawing forever. */
        const now = performance.now();
        if (w === rec.before && now - (rec.at || 0) < 1500) rec.flips = (rec.flips || 0) + 1; else rec.flips = 0;
        rec.before = rec.width; rec.at = now;
        if (rec.flips >= 3) return;
        rec.pieces.forEach((p) => { p.remove(); added.delete(p); });
        rec.pieces = [];
        rec.width = w;
        if (!w) return;
        const before = new Set(added);
        rec.draw(el, w);
        for (const p of added) if (!before.has(p)) rec.pieces.push(p);
    }

    /* A STAND-IN for a window that clips its own children (the console
       windows: .console-frame is overflow:hidden, for its rounded art), where
       snow put inside would be cut off at the edge. A box in the window's
       parent the same place, size and scale as the window — copied again
       whenever the window's style or class changes (Enlarge scales it) or its
       size does — with the snow inside it. The parent is what moves when the
       window is dragged, so the snow goes with it. */
    const standIns = new Map();       // window -> { box, mo }
    function standIn(el) {
        if (getComputedStyle(el).overflow === "visible" || !el.parentElement) return el;
        let s = standIns.get(el);
        if (!s) {
            const box = document.createElement("div");
            box.className = "xm-standin"; box.setAttribute("aria-hidden", "true");
            el.after(box); added.add(box);
            const sync = () => {
                // A window built and then moved into place takes its stand-in with it.
                if (el.parentNode && (box.parentNode !== el.parentNode || box.previousSibling !== el)) el.after(box);
                const c = getComputedStyle(el);
                box.style.cssText = `position:absolute;pointer-events:none;left:${el.offsetLeft}px;top:${el.offsetTop}px;` +
                    `width:${el.offsetWidth}px;height:${el.offsetHeight}px;transform:${c.transform};transform-origin:${c.transformOrigin};z-index:${c.zIndex === "auto" ? 1 : c.zIndex}`;
            };
            sync();
            const mo2 = new MutationObserver(sync);
            mo2.observe(el, { attributes: true, attributeFilter: ["style", "class"] });
            const ro2 = new ResizeObserver(sync); ro2.observe(el);
            s = { box, sync, stop() { mo2.disconnect(); ro2.disconnect(); } };
            standIns.set(el, s);
        }
        return s.box;
    }
    function capBox(el, w, o) {
        ensurePositioned(el);
        const r = o.radius != null ? o.radius : radiusOf(el);
        const seed = hash((o.key || el.id || el.className) + ":" + w);
        const cap = snowCap(boxTop(w, r), Object.assign({ mode: "box", radius: r, seed }, o));
        const into = standIn(el), b = into === el ? borders(el) : { t: 0, l: 0, b: 0 };
        return piece(into, cap.canvas, "xm-cap", { left: -b.l - cap.ox, top: -b.t - cap.oy, zIndex: o.z != null ? o.z : 2 });
    }
    /* NO ICICLES (4 Dec 2026, the owner's: "remove all icicles from the
       bottoms of windows etc"). Nothing is hung under a window, row, button
       or tile any more. The callers still roll their dice for one, so every
       other piece of snow keeps the look its key gave it. */
    const NO_ICICLES = true;
    function icicleBox(el, w, o) {
        if (NO_ICICLES) return null;
        ensurePositioned(el);
        const r = o.radius != null ? o.radius : radiusOf(el);
        const ic = icicles(w, r, Object.assign({ seed: hash("ice:" + (o.key || el.id || el.className) + ":" + w) }, o));
        const into = standIn(el), b = into === el ? borders(el) : { t: 0, l: 0, b: 0 };
        // From the bottom, so a window that grows or shrinks keeps them on its edge.
        return piece(into, ic.canvas, "xm-ice", { left: -b.l - ic.ox, top: `calc(100% + ${b.b - ic.oy}px)`, zIndex: o.z != null ? o.z : 2 });
    }
    function capText(el, w, o) {
        ensurePositioned(el);
        const cs = getComputedStyle(el);
        const h = Math.ceil(el.getBoundingClientRect().height);
        const cv = document.createElement("canvas"); cv.width = w + 8; cv.height = h + 30;
        const ctx = cv.getContext("2d");
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        try { ctx.letterSpacing = cs.letterSpacing; } catch (e) { /* older engines: a pixel out, no more */ }
        const m = ctx.measureText(el.textContent);
        const L = parseFloat(cs.lineHeight), A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent;
        const base = (L - (A + D)) / 2 + A + 15;
        ctx.fillStyle = "#000";
        ctx.fillText(el.textContent, 0, base);
        const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
        const prof = [];
        for (let x = 0; x < w; x++) {
            let top = null;
            for (let y = 0; y < cv.height; y++) if (data[(y * cv.width + x) * 4 + 3] > 140) { top = y - 15; break; }
            prof.push(top);
        }
        const cap = snowCap(prof, { mode: "text", depth: o.depth, seed: hash("txt:" + el.textContent + w), sparkles: true });
        return piece(el, cap.canvas, "xm-cap", { left: -cap.ox, top: -cap.oy });
    }
    // Snow on a sprite: its own outline, read from its alpha. In the parent, since an <img> has no children.
    /* Drawn for the sprite's size and place at the time, and drawn again
       when either changes (27 Oct 2026, the bug scan): a phone turned on its
       side gives the Mazes tab a bigger icon, and its cap stayed the small
       one, up in a corner. The cap and where it was drawn for ride on the
       <img> (__xmCap, __xmAt); capIcons() compares. */
    const geomOf = (img) => [img.offsetWidth, img.offsetHeight, img.offsetLeft, img.offsetTop].join(",");
    function capImage(img) {
        const parent = img.parentElement;
        if (!parent) return;
        const m = /url\("?(.*?)"?\)/.exec(getComputedStyle(img).content || "");
        const src = m ? m[1] : img.currentSrc || img.src;
        const im = new Image();
        im.onload = () => {
            if (!on) return;
            if (img.__xmCap) { img.__xmCap.remove(); added.delete(img.__xmCap); img.__xmCap = null; }
            const w = img.offsetWidth, h = img.offsetHeight;
            if (!w || !h) { img.__xmAt = geomOf(img); return; }
            ensurePositioned(parent);
            img.__xmAt = geomOf(img);
            const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
            const ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false;
            ctx.drawImage(im, 0, 0, w, h);
            const d = ctx.getImageData(0, 0, w, h).data, prof = [];
            for (let x = 0; x < w; x++) { let t = null; for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 140) { t = y; break; } prof.push(t); }
            const cap = snowCap(prof, { mode: "text", depth: 2.4, seed: hash("img:" + src), sparkles: false });
            img.__xmCap = piece(parent, cap.canvas, "xm-cap", { left: img.offsetLeft - cap.ox, top: img.offsetTop - cap.oy, zIndex: 3 });
        };
        im.src = src;
    }
    /* Snow on the tab icons. Not on the console handset in the top bar (the
       owner's: "looks odd, remove that"), nor on the Events tab's microphone
       (26 Oct: "remove the snow from the microphone events icon"). An icon
       already capped is capped again if it has changed size or place since
       (__xmAt is cleared while that is under way, so it is asked once). */
    function capIcons() {
        document.querySelectorAll(".chrome-nav-icon").forEach((im) => {
            if (im.closest(".chrome-nav-btn-events")) return;
            if (!im.__xm) { im.__xm = true; capImage(im); return; }
            if (im.__xmAt != null && im.__xmAt !== geomOf(im)) { im.__xmAt = null; capImage(im); }
        });
    }

    // ---------- what goes where ----------
    function decorateWindows() {
        // The console windows too (the game's, Pura Panic's, the site console): every window wears the snow.
        document.querySelectorAll(".chrome-window, .modal, .console-frame").forEach((win) => {
            if (hosts.has(win) || !win.offsetWidth) return;
            const isModal = win.classList.contains("modal");
            host(win, (el, w) => {
                /* THE PEEKING RAT peeks over the SNOW, not the window's edge (the
                   owner's: "the snow should be behind the peeking rat"). Under
                   his body the drift lies flat at RAT_LEDGE deep, so its surface
                   is the ledge; he is lifted by the same so his paws rest on it;
                   and the snow sits behind him. */
                const rat = el.querySelector(":scope > .window-peek-rat");
                const b = borders(el);
                const up = rat && rat.offsetWidth ? RAT_LEDGE : 0;
                const clamp = up ? [{ x0: rat.offsetLeft + b.l + rat.offsetWidth * 0.26, x1: rat.offsetLeft + b.l + rat.offsetWidth * 0.94, max: up, min: up }] : [];
                if (up) lift(rat, up);
                const key = el.id || (isModal ? "modal" : "window");
                capBox(el, w, { depth: w > 420 ? 6 : 4.5, key, z: 1, clamp });
                icicleBox(el, w, { maxLen: w > 420 ? 18 : 12, key, z: isModal ? 5 : 1 });
                hats(el);
            });
        });
    }

    /* Rows come and go as the list is filtered and re-rendered, so they are
       decorated as they appear. Each is keyed to its own text, so a maze
       keeps its own snow wherever it lands, and each draws its own LOOK from
       that key — how deep, blown which way, a bare patch or two, a clump
       slid over a corner, icicles long or short or none — so a column of
       rows never reads as one stamp repeated. */
    function decorateRows() {
        document.querySelectorAll(".chrome-list-row").forEach((row) => {
            if (hosts.has(row) || !row.offsetWidth || row.closest(".opening-featured")) return;
            const key = "row:" + (row.textContent || "").replace(/\s+/g, " ").slice(0, 60);
            host(row, (el, w) => {
                const r = prng(hash(key));
                // Four looks, so neighbouring rows read as different snowfalls.
                const look = r();
                const dusting = look < 0.22, drifted = look >= 0.55 && look < 0.82, heavy = look >= 0.82;
                const depth = dusting ? 1.5 + r() * 0.9 : heavy ? 4.8 + r() * 1.6 : 2.4 + r() * 1.8;
                const drifts = [];
                let tilt = (r() - 0.5) * 0.8;
                if (drifted) {
                    // Blown to one end and heaped up against it.
                    const end = r() < 0.5 ? 0.12 : 0.88;
                    tilt = end < 0.5 ? -1.1 : 1.1;
                    drifts.push({ at: w * end, w: 16 + r() * 26, h: depth * (1.1 + r() * 0.7) });
                }
                if (heavy || r() < 0.35) for (let i = 0, m = heavy ? 2 : 1; i < m; i++)
                    drifts.push({ at: w * (0.18 + r() * 0.64), w: 8 + r() * 22, h: depth * (0.6 + r() * 0.8) });
                const bare = [];
                if (!heavy && r() < 0.5) for (let i = 0, m = 1 + Math.floor(r() * 2); i < m; i++) bare.push({ at: w * (0.15 + r() * 0.7), w: 12 + r() * 46 });
                const slipSide = r(), slip = 2 + Math.floor(r() * (heavy ? 6 : 4));
                capBox(el, w, {
                    depth, tilt, bare, drifts, key, maxMul: 2.6, sparkles: r() < 0.3,
                    slipL: !dusting && slipSide < 0.2 ? slip : 0, slipR: !dusting && slipSide > 0.8 ? slip : 0
                });
                const iceRoll = r();
                if (iceRoll > (dusting ? 0.7 : 0.2)) icicleBox(el, w, {
                    maxLen: dusting ? 3 + r() * 2 : heavy ? 7 + r() * 5 : 4 + r() * 5,
                    gap: heavy ? 1.4 + r() * 1.5 : 2 + r() * 3.5, key, thinRim: !heavy,
                    side: iceRoll > 0.72 ? (r() < 0.5 ? -1 : 1) : 0
                });
                const th = el.querySelector(".row-thumb");
                if (th && r() < 0.75) {
                    ensurePositioned(th);
                    const s = hash(key);
                    const rr = Math.max(0, radiusOf(th) - 1) + "px";
                    const left = s % 2 === 1;
                    const p = piece(th, paneSnow(22 + (s % 17), 8 + (s % 6), s, left ? "bl" : "br"), "xm-pane", { bottom: 0, zIndex: 2 });
                    if (left) { p.style.left = "0"; p.style.borderBottomLeftRadius = rr; }
                    else { p.style.right = "0"; p.style.borderBottomRightRadius = rr; }
                    // The row's host record owns the pile too, so a redraw clears it.
                }
            });
        });
    }

    /* THE OPENING VIEW'S TILES (5 Nov 2026, the owner's: "more subtle here").
       Its spotlight, cards, game tiles, On now rows, Explore buttons and
       Featured rows, in lighter snow than the archive's rows: a dusting most
       of the time, a thin drift on some, bare patches, and only now and then
       a short icicle, since these tiles stand in a tight grid with pictures
       on them. Still each its own look, from a key of its own text. The
       tiles clip their own children, so css/skin-xmas.css opens them up. */
    const OPENING_TILES = ".opening-card, .opening-game, .opening-now-row, .opening-explore button, .opening-featured .chrome-list-row";
    function decorateOpening() {
        const spot = document.querySelector(".opening-spot");
        // A fixed key: the spotlight's text changes with its slide, and its snow shouldn't.
        if (spot && spot.offsetWidth && !hosts.has(spot)) host(spot, (el, w) => {
            capBox(el, w, {
                depth: 2.2, key: "opening-spot", sparkles: true, maxMul: 2.2,
                drifts: [{ at: w * 0.92, w: 30, h: 2.4 }]
            });
        });
        document.querySelectorAll(OPENING_TILES).forEach((tile) => {
            if (hosts.has(tile) || !tile.offsetWidth) return;
            const key = "opening:" + (tile.textContent || "").replace(/\s+/g, " ").slice(0, 60);
            host(tile, (el, w) => {
                const r = prng(hash(key));
                const look = r();
                const dusting = look < 0.55, drifted = look >= 0.8;
                const depth = dusting ? 2.1 + r() * 0.7 : 2.7 + r() * 1.1;      // (17 Nov) a touch deeper: drawn soft, the old dusting read as a thin line
                const drifts = [];
                let tilt = (r() - 0.5) * 0.6;
                if (drifted) {
                    const end = r() < 0.5 ? 0.14 : 0.86;
                    tilt = end < 0.5 ? -0.8 : 0.8;
                    drifts.push({ at: w * end, w: 12 + r() * 18, h: depth * (0.8 + r() * 0.5) });
                }
                const bare = [];
                if (r() < 0.6) for (let i = 0, m = 1 + Math.floor(r() * 2); i < m; i++) bare.push({ at: w * (0.15 + r() * 0.7), w: 10 + r() * 34 });
                /* no bare patches (17 Nov 2026, his: "every tile's snow on top is not full coverage"): it tapers only over the corners, as the main window's does */
                capBox(el, w, { depth, tilt, drifts, key, maxMul: 2.2, sparkles: r() < 0.2 });
                // Never on the small buttons, where the icicles' rim read as a white underline.
                if (r() > 0.75 && !el.matches(".opening-explore button, .opening-now-row")) icicleBox(el, w, { maxLen: 2 + r() * 2.5, gap: 3 + r() * 3.5, key, thinRim: true, side: r() < 0.5 ? -1 : 1 });
                // A little snow banked in one corner of some cards' pictures.
                const pic = el.querySelector(".opening-card-pic");
                if (pic && r() < 0.35) {
                    ensurePositioned(pic);
                    const s = hash(key), left = s % 2 === 1;
                    const p = piece(pic, paneSnow(18 + (s % 13), 6 + (s % 4), s, left ? "bl" : "br"), "xm-pane", { bottom: 0, zIndex: 2 });
                    if (left) p.style.left = "0"; else p.style.right = "0";
                }
            });
        });
    }

    function hats(win) {
        const put = (rat, opts, fx, fy, cls) => {
            if (!rat || !rat.offsetWidth) return;
            const hat = santaHat(opts);
            const x = rat.offsetLeft + rat.offsetWidth * fx - hat.brimLeft;
            const y = rat.offsetTop - (lifted.get(rat) ? lifted.get(rat).by : 0) + rat.offsetHeight * fy - hat.brimY;
            piece(win, hat, "xm-hat" + (cls ? " " + cls : ""), { left: Math.round(x), top: Math.round(y), zIndex: 4 });
        };
        // Brim centred between the ears, tip flopped back off the head.
        put(win.querySelector(":scope > .window-peek-rat"), { brim: 22, height: 17, lean: 15, tilt: 0, seed: 11, furLeft: 2 }, 0.545, 0.185);    }

    function decorateHeader() {
        const hd = document.querySelector(".site-header");
        if (!hd || hosts.has(hd)) return;
        host(hd, (el, w) => {
            const F = festoon(w, 1225);
            const amb = document.createElement("canvas");
            amb.className = "xm-piece xm-glow"; amb.width = w; amb.height = F.AH;
            amb.style.cssText = `left:0;top:calc(100% - ${F.AT - 1}px);width:${w}px;height:${F.AH}px;z-index:-1`;
            const cv = document.createElement("canvas");
            cv.className = "xm-piece xm-lights"; cv.width = w; cv.height = F.H;
            cv.style.cssText = `left:0;top:calc(100% + 1px);width:${w}px;height:${F.H}px`;
            [amb, cv].forEach((c) => { c.setAttribute("aria-hidden", "true"); el.appendChild(c); added.add(c); });
            const ctx = cv.getContext("2d"), actx = amb.getContext("2d");
            const paint = (t) => { F.draw(ctx, t); F.ambient(actx, t); };
            paint(reduceMq.matches ? null : performance.now() / 1000);
            el.__xmPaint = paint;
            const brand = el.querySelector(".brand");
            // Pinned over the M's top-left corner: the berries sit on it.
            const word = el.querySelector(".brand-text");
            if (word) {
                ensurePositioned(word);
                const ink = firstInk(word), h = holly();
                piece(word, h, "xm-holly", { left: ink.x + 1 - h.pinX, top: ink.y + 1 - h.pinY, zIndex: 3 });
            }
        });
        lightsClock();
    }
    // One slow clock for the lights: twelve frames a second is plenty for a breath.
    function lightsClock() {
        const hd = document.querySelector(".site-header");
        if (rafId || reduceMq.matches || !hd) return;
        /* A timer at twelve a second, not a frame loop that skipped four frames in five (1 Dec 2026, the bug scan: it woke 60 times
           a second, 144 on a fast screen), and resting while the page is hidden or the Hallway is over the top bar (css/hallway.css
           hides the lights there; they were still repainted behind the walk). */
        const tick = () => {
            rafId = setTimeout(tick, 83);
            if (document.hidden || document.documentElement.classList.contains("hallway-open")) return;
            if (hd.__xmPaint) hd.__xmPaint(performance.now() / 1000);
        };
        rafId = setTimeout(tick, 83);
    }

    function decorateMisc() {
        capIcons();
        // The title's own words only, never the snow this put inside them.
        document.querySelectorAll(".hero-title > span:not(.xm-piece)").forEach((s) => {
            if (!hosts.has(s)) host(s, (el, w) => capText(el, w, { depth: 3.2 }));
        });
        /* No drift on the atlas (1 Dec 2026, the owner's): its page fits the
           window with the footer always showing, and snow settling at the
           bottom covered it. The snow still falls there (see NO_GROUND). */
        const ft = NO_GROUND ? null : document.querySelector(".site-footer");
        if (ft && !hosts.has(ft)) host(ft, (el, w) => {
            ensurePositioned(el);
            /* Exactly the footer's width: a full-width piece any wider gives
               the page a horizontal scrollbar, which on a page that just fits
               (the landing page) brought a vertical one, which changed the
               width, which redrew this, round and round — "the landing page
               is shaking". */
            const room = footerRoom(el);
            const cv = document.createElement("canvas");
            cv.className = "xm-piece xm-drift"; cv.setAttribute("aria-hidden", "true");
            cv.width = w; cv.height = room + 8;
            cv.style.cssText = `left:0;top:${2 - cv.height}px;width:${w}px;height:${cv.height}px`;
            el.appendChild(cv); added.add(cv);
            drift = { cv, w, room, profile: driftProfile(w, 1224) };
            paintDrift();
        });
    }

    /* ---------- the snowfall: one fixed canvas ----------
       Gentle most of the time, with the odd bigger flake drifting down among
       the small ones (the owner's: "in the gentle snowfall, have the
       occasional slightly bigger snowflakes fall"). And every minute or two
       a BLIZZARD blows through ("the occasional burst of being a
       blizzard"): eight to fourteen seconds of it, eased in and out, ten
       times the snow (most of it bigger than the gentle fall's) falling
       faster on a gusting wind from one side, the small flakes streaking
       with it. Only more snow: no white haze over the page (tried, and the
       owner's verdict was "don't make the screen go white"). The same pool
       of flakes throughout: a blizzard only lets the rest of it be seen, so
       nothing is created or thrown away. */
    let snow = null;
    let storm = 0;                       // how much of a blizzard it is right now, 0..1
    /* The width the fixed, inset:0 canvases (the snowfall, the shovel's) are
       SHOWN at: the window less its scrollbar (18 Nov 2026, the bug scan).
       innerWidth counts a desktop's scrollbar too, so they were drawn 10 to
       17px wider than shown and squeezed to fit: the pixel flakes lost a
       column here and there, and the shovel was drawn up to that far left of
       the pointer towards the right of the screen. The Halloween bats size by
       the same. */
    const viewW = () => document.documentElement.clientWidth || innerWidth;
    function snowfall() {
        if (reduceMq.matches) return;
        const cv = document.createElement("canvas");
        cv.className = "xm-snowfall"; cv.setAttribute("aria-hidden", "true");
        document.body.appendChild(cv); added.add(cv);
        const ctx = cv.getContext("2d");
        let W = 0, H = 0, flakes = [], gentle = 0;
        const rnd = prng(20261225);
        const SHAPES = {
            1: [[0, 0]],
            2: [[0, 0], [1, 0], [0, 1], [1, 1]],
            3: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
            // A soft clump, and two crystals: the bigger ones only now and then.
            4: [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2], [1, 3], [2, 3]],
            5: [[2, 0], [2, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [2, 3], [2, 4], [1, 1], [3, 1], [1, 3], [3, 3]],
            7: [[3, 0], [1, 1], [3, 1], [5, 1], [2, 2], [3, 2], [4, 2], [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
                [2, 4], [3, 4], [4, 4], [1, 5], [3, 5], [5, 5], [3, 6]]
        };
        const MID = { 4: null, 5: [2, 2], 7: [3, 3] };
        // heavy: one of the blizzard's own flakes, which are mostly the middling sizes.
        function make(y, heavy) {
            const r = rnd();
            const size = heavy ? (r < 0.3 ? 1 : r < 0.75 ? 2 : 3)
                : r < 0.48 ? 1 : r < 0.78 ? 2 : r < 0.93 ? 3 : r < 0.975 ? 4 : r < 0.994 ? 5 : 7;
            // The big ones fall slowest and sway widest, as big flakes do.
            const v = size >= 4 ? 14 + rnd() * 8 : 9 + size * 7 + rnd() * 8;
            return { x: rnd() * (W + 200) - 100, y: y != null ? y : -10, size, v, sway: 6 + rnd() * (size >= 4 ? 24 : 16), ph: rnd() * 6.28,
                     f: 0.25 + rnd() * 0.5, a: size === 1 ? 0.55 : size === 2 ? 0.8 : 0.95 };
        }
        function resize() {
            /* A phone's address bar showing or hiding on scroll changes only the
               height: the snow already falling carries on rather than starting over. */
            const wider = viewW() !== W;
            W = cv.width = viewW(); H = cv.height = innerHeight;
            /* No more than 500 gentle flakes (1 Dec 2026, the owner's, from the bug scan): by area alone a 4K window had 1,185, and ten
               times that in its pool. A big screen now has the snow a 1920x1080 one has. */
            gentle = Math.min(500, Math.round(W * H / 7000));
            if (wider) { flakes = Array.from({ length: gentle * 10 }, (_, i) => make(rnd() * H, i >= gentle)); bank = null; }
        }

        /* THE WINDOW'S OWN BANK (27 Nov 2026, the owner's: on a smaller window
           "the snow doesn't settle at the bottom of the page/window"). The
           footer's drift is the only ground, and on a window too short to
           show the footer the flakes fell straight out of the bottom of it.
           So a low bank of the same rolling snow lies along the window's
           foot, the flakes land on it, and it grows with the footer's drift
           to BANK_MAX deep at most (it lies over the page, so never deep).
           As the footer's drift scrolls into view the bank sinks out of the
           bottom of the window by as much, handing over to it. */
        const BANK_MAX = 9;
        let bank = null;                 // { cv, d, top: surface row per column, H: its height }
        function makeBank(d) {
            const BH = d + 2, cv = document.createElement("canvas");
            cv.width = W; cv.height = BH;
            const c = cv.getContext("2d"), img = c.createImageData(W, BH), px = new Uint32Array(img.data.buffer);
            const prof = driftProfile(W, 2512), floorH = Math.max(3, d * 0.6), top = new Int16Array(W);
            const hOf = (x) => floorH + (d - floorH) * prof[x < 0 ? 0 : x >= W ? W - 1 : x];
            for (let x = 0; x < W; x++) top[x] = BH - Math.round(hOf(x));
            for (let x = 0; x < W; x++) {
                const t = top[x], slope = -(hOf(x + 4) - hOf(x - 4)) / 8;
                const shadeBand = slope > 0.05 ? Math.min(3, 1 + Math.round(slope * 12)) : 0, litBand = slope < -0.05 ? 2 : 1;
                for (let y = t; y < BH; y++) {
                    const k = y - t;
                    let col = k < litBand ? PX.K : k < litBand + shadeBand ? PX.S : PX.B;
                    if (col === PX.B && ((x * 7 + y * 13) % 23 === 0)) col = PX.K;
                    px[y * W + x] = col;
                }
                const above = Math.min(t, x > 0 ? top[x - 1] : t, x < W - 1 ? top[x + 1] : t);
                for (let y = Math.max(0, above - 1); y < t; y++) px[y * W + x] = PX.O;
            }
            c.putImageData(img, 0, 0);
            return { cv, d, top, H: BH };
        }
        resize();

        // The blizzard's clock: the first after a minute or so, then every one to two and a half.
        const t0 = performance.now() / 1000;
        let next = t0 + 50 + rnd() * 50, start = -1, hold = 10, wind = 1, windMax = 110;
        function intensity(t) {
            if (start < 0 && t >= next) { start = t; hold = 8 + rnd() * 6; wind = rnd() < 0.5 ? -1 : 1; windMax = 90 + rnd() * 60; }
            if (start < 0) return 0;
            const u = t - start, IN = 2.5, OUT = 3.5;
            if (u > IN + hold + OUT) { start = -1; next = t + 60 + rnd() * 90; return 0; }
            return u < IN ? smooth(u / IN) : u < IN + hold ? 1 : 1 - smooth((u - IN - hold) / OUT);
        }

        /* Each flake drawn as one small picture, made once (a dozen
           one-pixel fills per flake was most of the cost), and the streaks
           as single fills at a set alpha. */
        const sprites = {};
        for (const size of Object.keys(SHAPES)) for (const a of [0.55, 0.8, 0.95]) {
            const c = document.createElement("canvas"); c.width = c.height = 8;
            const x = c.getContext("2d");
            x.fillStyle = "rgba(255,255,255," + a + ")";
            for (const [dx, dy] of SHAPES[size]) x.fillRect(dx, dy, 1, 1);
            const mid = MID[size];
            if (mid) { x.clearRect(mid[0], mid[1], 1, 1); x.fillStyle = "rgba(190,228,255,0.9)"; x.fillRect(mid[0], mid[1], 1, 1); }
            sprites[size + ":" + a] = c;
        }
        /* NOTHING OVER THE GAME: the room's canvas (and, around the
           homepage's game window, the frame it plays in) is left out of the
           snowfall, so no flake ever crosses a piece of furni. Found again
           twice a second, since a game window can be opened, moved or shut. */
        const KEEP_OUT = "#ff-canvas, .ff-stage, iframe.ff-console-game";
        let holes = [], holesAt = 0;
        function findHoles(now) {
            if (now - holesAt < 500) return;
            holesAt = now;
            holes = [...document.querySelectorAll(KEEP_OUT)].map((e) => e.getBoundingClientRect())
                .filter((r) => r.width && r.height && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W);
        }
        let last = performance.now(), id = 0;
        /* PUT AWAY IN THE HALLWAY: css/hallway.css hides the canvas while html.hallway-open is on, but the
           loop went on drawing a screen of snow 60 times a second behind the walk, about 12% of a core
           (scan 18 Nov evening). It stops there, and starts again when the Hallway closes. */
        /* BEHIND A GAME TOO (4 Dec 2026, the owner's, from the bug scan): with Pura Panic, Scout's Trail or
           Fallin' Furni open in front, the snow went on at full rate under a game that wants every frame. It
           rests there as the Halloween bats do (js/skin-halloween.js, gameUp), and falls again when the game
           goes: asked on the game's own mazerats:game-front (its open class changes just after, hence the
           wait) and on <html>'s class for the Hallway and a phone's Fallin' Furni. */
        const doc = document.documentElement;
        const inHall = () => doc.classList.contains("hallway-open") || doc.classList.contains("ff-phone-open")
            || !!document.querySelector("#ff-overlay.open, #pura-overlay.open, #rr-overlay.open");
        const wake = () => { if (!id && !inHall()) { last = performance.now(); id = requestAnimationFrame(frame); } };
        const hallMo = new MutationObserver(wake);
        hallMo.observe(doc, { attributes: true, attributeFilter: ["class"] });
        let gameTimer = 0;
        const onGameFront = () => { clearTimeout(gameTimer); gameTimer = setTimeout(wake, 0); };
        document.addEventListener("mazerats:game-front", onGameFront);
        function frame(now) {
            if (inHall()) { id = 0; ctx.clearRect(0, 0, W, H); return; }
            id = requestAnimationFrame(frame);
            /* THE WINDOW'S SIZE AS IT IS NOW (27 Nov 2026): a resize event can
               carry a size the window passes through rather than the one it
               ends at (seen going to a phone's size: 1668px tall on an 812px
               window, and no event after), and the snow then fell out of
               sight, far below the window's foot. Two numbers, every frame. */
            if (W !== viewW() || H !== innerHeight) resize();
            // No more than 60 a second (1 Dec 2026, the bug scan): it is time-based, so a 144Hz screen only paid 2.4 times as much for the same snow.
            if (now - last < 15) return;
            const began = performance.now();
            const dt = Math.min(0.05, (now - last) / 1000); last = now;
            findHoles(now); cost.holes = holes.length;
            const t = now / 1000;
            storm = intensity(t);
            const gust = 1 + 0.35 * Math.sin(t * 1.7) + 0.25 * Math.sin(t * 0.6 + 1);
            const blow = wind * windMax * storm * gust;
            const shown = Math.round(gentle + (flakes.length - gentle) * storm);
            ctx.clearRect(0, 0, W, H);
            const back = blow > 0 ? -1 : 1, streak = storm > 0.3;
            /* THE FLAKES LAND ON THE FOOTER'S DRIFT (17 Nov 2026, the owner's: "snow fall shouldn't appear underneath the snow that grows at the
               bottom of the page ... snow is falling over the footer bar"): one reaching the drift's surface where it is has landed, and starts
               again at the top; nothing falls below it, so none crosses the footer. */
            let gTop = 0, gLeft = 0, gArr = null;
            let peak = Infinity;          // the footer drift's highest snow, on the screen
            if (drift && drift.top && drift.cv.isConnected) {
                const r = drift.cv.getBoundingClientRect();
                if (r.top < H) { gTop = r.top; gLeft = r.left; gArr = drift.top; }
                if (r.width) peak = r.top + (drift.peak != null ? drift.peak : r.height);
            }
            // The window's bank: as deep as the footer's drift, to BANK_MAX, and sunk by as much of that drift as has come into view.
            const bd = Math.min(BANK_MAX, footerDepth);
            if (!bank || bank.d !== bd) bank = makeBank(bd);
            const sink = Math.max(0, Math.min(bank.H, H - peak));
            // And no bank along the window's foot on the atlas: the flakes fall out of the bottom.
            const bankY = H - bank.H + sink, banked = !NO_GROUND && sink < bank.H;
            const ground = (x) => {
                const i = Math.round(x);
                const b = banked && i >= 0 && i < W ? bankY + bank.top[i] : Infinity;
                if (!gArr) return b;
                const j = Math.round(x - gLeft);
                return Math.min(b, j < 0 || j >= gArr.length ? Infinity : gTop + gArr[j]);
            };
            /* Only the flakes on show are moved while there is no blizzard (1 Dec 2026, the bug scan): the pool is ten times the gentle
               snow, all of it was moved every frame, and on a 4K window that was 13% of a core with nothing more on screen. The rest
               wait where they are, scattered at random already, and a blizzard brings them in as before. */
            const moving = storm > 0 ? flakes.length : Math.min(flakes.length, shown);
            for (let i = 0; i < moving; i++) {
                const f = flakes[i];
                f.y += f.v * (1 + 2.2 * storm) * dt;
                f.x += blow * (0.55 + f.size * 0.12) * dt;
                f.ph += f.f * dt * 2;
                if (f.y > H + 8) Object.assign(f, make(undefined, i >= gentle));
                if (f.x > W + 110) f.x -= W + 220; else if (f.x < -110) f.x += W + 220;
                const x = Math.round(f.x + Math.sin(f.ph) * f.sway * (1 - 0.6 * storm)), y = Math.round(f.y);
                if (y + f.size >= ground(x + f.size / 2)) { Object.assign(f, make(undefined, i >= gentle)); continue; }
                if (i >= shown) continue;
                ctx.drawImage(sprites[f.size + ":" + f.a], x, y);
                // Small flakes streak with the wind in a blizzard: fainter pixels trailing upwind.
                if (streak && f.size <= 3) {
                    ctx.globalAlpha = f.a * 0.5 * storm;
                    ctx.fillStyle = "#fff";
                    ctx.fillRect(x + back * (f.size + 1), y - 1, 2, 1);
                    if (storm > 0.6) { ctx.globalAlpha = f.a * 0.25 * storm; ctx.fillRect(x + back * (f.size + 3), y - 2, 2, 1); }
                    ctx.globalAlpha = 1;
                }
            }
            if (banked) ctx.drawImage(bank.cv, 0, bankY);
            // Wiped rather than clipped: the game's canvas sits inside its stage, and overlapping holes cancel in a clip.
            for (const r of holes) ctx.clearRect(r.left - 2, r.top - 2, r.width + 4, r.height + 4);
            settle(dt);
            cost.snow = cost.snow * 0.95 + (performance.now() - began) * 0.05;
        }
        id = requestAnimationFrame(frame);
        addEventListener("resize", resize);
        snow = {
            // Its canvas goes too: reduced motion turned on stops the snowfall without the rest of the skin.
            stop() { cancelAnimationFrame(id); hallMo.disconnect(); document.removeEventListener("mazerats:game-front", onGameFront); clearTimeout(gameTimer); removeEventListener("resize", resize); storm = 0; cv.remove(); added.delete(cv); },
            // For trying it out: a blizzard now.
            blizzard() { next = performance.now() / 1000; start = -1; }
        };
    }

    /* THE FOOTER'S SNOW PILES UP. The owner's: "keep it at its current level
       as the default starting level, but have it slowly increase in size
       over time"; then, of a pixel every forty seconds, "wayyyy too slow! It
       should be noticeably getting bigger within a minute or two, it can
       eventually reach and overlap the bottom of the main content window";
       and "make sure the foot snow is smooth, like rolling hills".

       So: FOOTER_START deep on every page, rising FOOTER_RATE pixels a
       second (four times that in a blizzard), until its highest hill climbs
       DRIFT_OVERLAP pixels over the bottom of the main window (footerRoom).
       The shape is long, low swells only, no lumps, and every column is
       within a pixel or so of its neighbours, so the silhouette reads as
       rolling hills; the valleys rise with the hills, so it is the same
       landscape getting deeper. One canvas, repainted in place as it grows. */
    const FOOTER_START = 7, FOOTER_RATE = 0.4, DRIFT_OVERLAP = 22, TOUCH_DRIFT_MAX = 16;
    let fallen = 0, footerDepth = FOOTER_START, drift = null;

    // How deep it may grow: up over the main window's bottom edge, or a modest bank where there is none.
    function footerRoom(ft) {
        const top = ft.getBoundingClientRect().top;
        let bottom = null, height = 0;
        document.querySelectorAll(".chrome-window").forEach((w) => {
            if (w.closest(".modal") || !w.offsetWidth) return;
            const r = w.getBoundingClientRect(), b = r.bottom;
            if (b <= top + 4 && (bottom == null || b > bottom)) { bottom = b; height = r.height; }
        });
        /* Its hills climb at least half way up the main window (17 Nov 2026, the owner's: "should continue until at least half way up the
           main content window"); it used to stop DRIFT_OVERLAP over its bottom edge. */
        /* Without a mouse there is no shovel to clear it (18 Nov 2026, the bug scan: on a phone it buried half the archive window in
           about nineteen minutes; the owner's "Cap lower on touch"). So there it is a soft frosting along the footer, at most
           TOUCH_DRIFT_MAX deep and never up past the gap below the main window, whatever the time. */
        if (!matchMedia("(hover: hover) and (pointer: fine)").matches) {
            const gap = bottom == null ? TOUCH_DRIFT_MAX : Math.round(top - bottom) - 4;
            return Math.max(FOOTER_START, Math.min(TOUCH_DRIFT_MAX, gap));
        }
        const room = bottom == null ? 60 : Math.round(top - bottom) + Math.max(DRIFT_OVERLAP, Math.round(height / 2));
        return Math.max(24, Math.min(1400, room));
    }
    // 0..1 along the footer: a few long swells, two to six hundred pixels apart.
    function driftProfile(w, seed) {
        const rnd = prng(seed);
        const waves = [
            { wl: 520 + rnd() * 260, a: 1, ph: rnd() * 6.3 },
            { wl: 230 + rnd() * 120, a: 0.55, ph: rnd() * 6.3 },
            { wl: 120 + rnd() * 50, a: 0.22, ph: rnd() * 6.3 }
        ];
        const out = new Float32Array(w);
        let lo = Infinity, hi = -Infinity;
        for (let x = 0; x < w; x++) {
            let v = 0;
            for (const k of waves) v += k.a * Math.sin(x / k.wl * Math.PI * 2 + k.ph);
            out[x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
        }
        for (let x = 0; x < w; x++) out[x] = (out[x] - lo) / Math.max(1e-6, hi - lo);
        return out;
    }
    const rgba = (c) => (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
    const PX = { O: rgba(C.O), K: rgba(C.K), B: rgba(C.B), S: rgba(C.S), D: rgba(C.D), CUT: rgba([214, 236, 250]) };
    /* Painted whole, or only columns x0..x1 (the shovel repaints just what it
       dug). The height of each column is the hills' less what has been dug out
       of it (drift.dug: + dug away, - snow thrown onto it); a column dug right
       down is left empty, so the footer shows through. */
    function paintDrift(x0, x1) {
        if (!drift) return;
        const { cv, w, room, profile } = drift;
        const H = cv.height, depth = Math.min(room, footerDepth);
        const ctx = cv.getContext("2d");
        // Valleys at three fifths of the hills, never thinner than the starting bank.
        const floorH = Math.min(depth, Math.max(FOOTER_START - 2, depth * 0.6));
        const dug = drift.dug;
        if (!drift.h || drift.h.length !== w) drift.h = new Float32Array(w);
        if (!drift.top || drift.top.length !== w) drift.top = new Int16Array(w);
        const h = drift.h, top = drift.top;
        let hi = H - 2;
        for (let x = 0; x < w; x++) {
            const v = floorH + (depth - floorH) * profile[x] - (dug ? dug[x] : 0);
            h[x] = v < 0.5 ? 0 : v;
            // An empty column's surface is the footer's top, for the snowfall to land on.
            top[x] = h[x] ? H - 2 - Math.round(h[x]) : H - 2;
            if (top[x] < hi) hi = top[x];
        }
        drift.peak = hi;                 // its highest snow, for the window's own bank to make way (snowfall)
        const a = x0 == null ? 0 : Math.max(0, Math.floor(x0) - 1), b = x1 == null ? w - 1 : Math.min(w - 1, Math.ceil(x1) + 1);
        const iw = b - a + 1;
        const img = ctx.createImageData(iw, H), px = new Uint32Array(img.data.buffer);
        const hs = (i) => h[i < 0 ? 0 : i >= w ? w - 1 : i];
        const solid = (i) => (i >= 0 && i < w && h[i] ? top[i] : Infinity);
        for (let x = a; x <= b; x++) {
            const t = top[x], X = x - a;
            if (!h[x]) {
                // Dug through: a wall of snow beside it gets its outline down to the footer.
                const side = Math.min(solid(x - 1), solid(x + 1));
                if (side !== Infinity) for (let y = Math.max(0, side - 1); y < H; y++) px[y * iw + X] = PX.O;
                continue;
            }
            // The slope from the heights either side, not the pixel steps, so the shading runs in a clean band.
            const slope = -(hs(x + 4) - hs(x - 4)) / 8;                        // + going down to the right
            const shadeBand = slope > 0.05 ? Math.min(6, 1 + Math.round(slope * 12)) : 0;  // a right-facing slope is in shade
            const litBand = slope < -0.05 ? 2 : 1;
            const cut = dug && dug[x] > 3;                                     // freshly dug: packed, a touch bluer
            for (let y = Math.max(0, t); y < H; y++) {
                let c = PX.B;
                const k = y - t;
                if (k < litBand) c = PX.K;
                else if (k < litBand + shadeBand) c = PX.S;
                if (c === PX.B && ((x * 7 + y * 13) % 23 === 0)) c = PX.K;     // grains of sparkle
                if (cut && k >= 1 && k < 7) c = k < 3 ? PX.CUT : ((x * 5 + y * 11) % 3 === 0 ? PX.S : c);
                if (y >= H - 4) c = y >= H - 2 ? PX.D : PX.S;                  // where it sits on the footer
                px[y * iw + X] = c;
            }
            // The outline along the top, filled down a step where the hill turns.
            const above = Math.min(t, solid(x - 1), solid(x + 1));
            for (let y = Math.max(0, above - 1); y < t; y++) px[y * iw + X] = PX.O;
        }
        ctx.putImageData(img, a, 0);
        if (x0 != null) return;
        /* A line of the fansites strip the snow has buried right across is
           re-inked for the snow, as the frozen Fallin' Furni panel is: deep
           blue with a white edge. Until then it keeps its own colour. */
        /* Link by link, by the snow under each (4 Dec 2026, the owner's, from
           the bug scan): the whole line used to wait for the valleys, the
           drift's lowest snow, so a link on a hill kept its pale blue on the
           white, 1.8:1. Now each link (and the title) is re-inked once the
           snow under most of it is past its middle. */
        const cr = cv.getBoundingClientRect();
        document.querySelectorAll(".fellow-fansites > p, .fellow-fansites-item").forEach((p) => {
            const r = p.getBoundingClientRect();
            if (!r.width) return;
            const mid = r.top + r.height / 2;
            let buried = 0, n = 0;
            for (let x = Math.max(r.left, cr.left); x < Math.min(r.right, cr.right); x += 3) {
                const c = Math.round(x - cr.left);
                n++;
                if (h[c] && cr.top + top[c] < mid) buried++;
            }
            const snowed = n > 0 && buried * 2 > n;
            /* A line with links in it goes by its links, so one line is
               never half re-inked as a whole and half link by link. */
            p.classList.toggle("xm-snowed", snowed && !p.querySelector(".fellow-fansites-item"));
            if (p.classList.contains("fellow-fansites-item")) p.classList.toggle("xm-snowed", snowed);
        });
    }
    function settle(dt) {
        if (!drift) return;
        fallen += dt * FOOTER_RATE * (1 + 3 * storm);
        const d = Math.min(drift.room, FOOTER_START + Math.floor(fallen));
        if (d === footerDepth) return;
        footerDepth = d;
        paintDrift();
    }

    /* ---------- DIGGING THE DRIFT OUT ----------
       The owner's (17 Nov 2026): "some sort of mini-game (or just fun feature)
       where users can get rid of the snow drift at the bottom of the page";
       of the ideas, the shovel, from mock-ups (a red snow shovel, "a better
       quality drawing, and perhaps a bit smaller").

       Over the drift's snow the cursor is a snow shovel, its blade's lip at
       the pointer. Hold the button and drag: the snow comes away down to the
       blade, but no more than a layer (STROKE) a pass, so going deeper takes
       pass after pass and leaves stepped walls; what comes off is thrown back
       over your shoulder in chunks, which land on the drift as little heaps
       (or fall away off the page). Dug right down, the footer shows through.
       Left alone, the snow fills back in, a pixel a second (four in a
       blizzard), the hole softening as it does.

       Mouse and pen only: a finger dragging the page is scrolling it. And
       never over a link, button or anything else that takes a click (the
       footer's links show through the drift), so nothing under the snow is
       taken away from anyone. */
    const DIG = { BLADE: 7, STROKE: 26, REFILL: 1, CHUNK: 300 };
    const dhash = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const SHV = {
        wood: { lit: [226, 172, 108], mid: [184, 124, 66], dark: [128, 80, 40], grain: [158, 102, 52], out: [72, 40, 18] },
        red: { lit: [240, 104, 96], face: [222, 62, 60], mid: [200, 46, 48], dark: [150, 30, 36], rib: [164, 30, 38], spec: [255, 184, 174], out: [92, 16, 24] },
        steel: { lit: [222, 228, 236], mid: [164, 172, 186], dark: [112, 120, 138], out: [58, 64, 80] },
        grip: { lit: [124, 126, 144], mid: [60, 60, 72], dark: [32, 32, 40], out: [16, 16, 22] }
    };
    /* The shovel as pixel art at 1:1. The handle runs along a whole-pixel
       direction (a across, b up: (1,1) is 45 degrees, (2,1) flatter) so every
       edge is a clean staircase; lit from the top left like everything else;
       each material outlined in its own darkest shade, side neighbours only.
       flip: mirrored, the blade leading to the right. load: a heap of snow in
       the scoop, piled highest in the middle so its underside follows the
       blade, lumpy and round (the owner's: not "a flat bottom"). */
    function shovelSprite(dir, flip, load) {
        const [a, b] = dir, L = Math.hypot(a, b), R = 48, S = R * 2 + 1;
        const px = new Map(), key = (x, y) => x + "," + y;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            const fx = flip ? -dx : dx;
            const t = (a * fx - b * dy) / L;          // along the handle, + toward the grip
            const n = (b * fx + a * dy) / L;          // across it, + toward the shaded side
            let m = null, c = null;
            if (t >= 1 && t <= 26 && n >= -1.12 && n < 1.5) {
                m = "wood"; c = n < -0.75 ? SHV.wood.lit : n > 0.75 ? SHV.wood.dark : SHV.wood.mid;
                if (c === SHV.wood.mid && (Math.round(t * L) % 7 === 3)) c = SHV.wood.grain;
            } else if (t >= -2.2 && t < 1 && n >= -2 && n < 2.4) {
                m = "steel"; c = n < -0.9 ? SHV.steel.lit : n > 1.2 ? SHV.steel.dark : SHV.steel.mid;
                if (Math.abs(t + 0.6) < 0.5 && Math.abs(n - 0.2) < 0.5) c = SHV.steel.dark;
                if (Math.abs(t + 0.6) < 0.5 && Math.abs(n + 0.6) < 0.4) c = SHV.steel.lit;
            } else if (t >= -17.5 && t < -2.2) {
                const w = Math.min(6.6 + (-2.2 - t) * 0.12, 2.4 + (-2.2 - t) * 1.5), an = Math.abs(n);
                if (an <= w) {
                    m = "red";
                    if (t < -16) { m = "steel"; c = n < -1 ? SHV.steel.lit : n > 2 ? SHV.steel.dark : SHV.steel.mid; }
                    else if (an > w - 1.1) c = n < 0 || t > -4.2 ? SHV.red.lit : SHV.red.dark;
                    else if (Math.abs(an - 3.3) < 0.36 && t < -4.5) c = SHV.red.rib;
                    else if (an - 3.3 > -1.05 && an - 3.3 <= -0.36 && t < -4.5) c = n < 0 ? SHV.red.lit : SHV.red.face;
                    else if (t > -8.4 && t < -5.6 && n > -5.6 && n < -4.4) c = SHV.red.spec;
                    else if (t > -6.2 && t < -5 && n > -6 && n < -4) c = SHV.red.lit;
                    else c = n < -0.8 ? SHV.red.face : SHV.red.mid;
                }
            }
            if (!m && t > 26 && t <= 35.4) {                    // the Y grip: wooden arms, a black crossbar
                const u0 = t - 26, f = Math.min(4.8, u0 * 0.78), arm = u0 <= 7.6 && Math.abs(Math.abs(n) - f) <= 0.95;
                const bar = u0 >= 7.2 && Math.abs(n) <= 5.8 - Math.max(0, u0 - 8.8) * 2.6;
                if (bar) m = "grip";
                else if (u0 <= 1.6 && Math.abs(n) <= 1.6) { m = "steel"; c = SHV.steel.mid; }
                else if (arm) { m = "wood"; c = n < 0 ? (Math.abs(n) - f < -0.2 ? SHV.wood.mid : SHV.wood.lit) : (Math.abs(n) - f > 0.2 ? SHV.wood.dark : SHV.wood.mid); }
            }
            if (m) px.set(key(dx, dy), [m, c]);
        }
        for (const [k, v] of px) if (v[0] === "grip") {
            const [x, y] = k.split(",").map(Number), ul = px.get(key(x - 1, y - 1)), dr = px.get(key(x + 1, y + 1));
            v[1] = !ul || ul[0] !== "grip" ? SHV.grip.lit : !dr || dr[0] !== "grip" ? SHV.grip.dark : SHV.grip.mid;
        }
        const RANK = { steel: 1, wood: 2, red: 3, grip: 4 }, out = new Map();
        for (const [k, v] of px) {
            const [x, y] = k.split(",").map(Number);
            for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const kk = key(x + ox, y + oy);
                if (!px.has(kk) && (!out.has(kk) || RANK[v[0]] > RANK[out.get(kk)])) out.set(kk, v[0]);
            }
        }
        const pix = new Map();
        for (const [k, m] of out) pix.set(k, SHV[m].out);
        for (const [k, v] of px) pix.set(k, v[1]);
        const at = (t, n) => [(flip ? -1 : 1) * (a * t + b * n) / L, (-b * t + a * n) / L];
        if (load) {
            const lumps = [];
            for (let t = -15.2; t <= -4; t += 2.4) for (let n = -5.6; n <= 5.6; n += 2.3) {
                const j = dhash(Math.round(t * 10), Math.round(n * 10) + 99), tt = t + (j - 0.5) * 1.2, nn = n + (dhash(Math.round(n * 10), Math.round(t * 10)) - 0.5) * 1.2;
                const w = Math.min(6.6 + (-2.2 - tt) * 0.12, 2.4 + (-2.2 - tt) * 1.5) - 0.6;
                if (Math.abs(nn) > w + 0.8) continue;
                const cn = Math.abs(nn) / 6.5, ct = Math.abs(tt + 9.6) / 6.5;
                const up = Math.max(0, 1 - cn * cn - ct * ct) * 7 + j * 1.5;
                const r = 1.9 + dhash(Math.round(tt * 7), Math.round(nn * 7)) * 1.5 + up * 0.08;
                const [x, y] = at(tt, nn); lumps.push([x, y - up, r, up]);
            }
            lumps.sort((p, q) => p[3] - q[3]);
            const heap = new Map();
            for (const [cx, cy, r, up] of lumps) for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
                const lx = (x + 0.5 - cx) / r, ly = (y + 0.5 - cy) / r;
                if (lx * lx + ly * ly > 1) continue;
                const l = -lx * 0.5 - ly * 0.85 + (up - 3.5) * 0.06 + (dhash(x, y) - 0.5) * 0.2;
                heap.set(key(x, y), l > 0.5 ? C.K : l > -0.1 ? C.B : l > -0.65 ? C.S : C.D);
            }
            for (const k of heap.keys()) { const [x, y] = k.split(",").map(Number); for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const kk = key(x + ox, y + oy); if (!heap.has(kk)) pix.set(kk, C.O); } }
            for (const [k, c] of heap) pix.set(k, c);
        }
        const cv = document.createElement("canvas"); cv.width = cv.height = S;
        const g = cv.getContext("2d"), img = g.createImageData(S, S);
        for (const [k, c] of pix) {
            const [x, y] = k.split(",").map(Number), X = x + R, Y = y + R;
            if (X < 0 || Y < 0 || X >= S || Y >= S) continue;
            const i = (Y * S + X) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        const tip = at(-17, 0);
        return { cv, ox: R + tip[0], oy: R + tip[1] };   // where the blade's lip is, in the picture
    }
    // A thrown chunk of snow, lumpy, lit from the top left, outlined.
    function chunkSprite(r, seed) {
        const S = Math.ceil(r * 2 + 5), m = S / 2, cells = new Map(), key = (x, y) => x + "," + y;
        const blobs = [[m, m, r]];
        for (let j = 0; j < 3 && r >= 2; j++) { const an = dhash(seed, j) * 6.28; blobs.push([m + Math.cos(an) * r * 0.6, m + Math.sin(an) * r * 0.5, r * (0.45 + dhash(seed, j + 5) * 0.3)]); }
        for (const [cx, cy, rr] of blobs) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            const lx = (x + 0.5 - cx) / rr, ly = (y + 0.5 - cy) / rr;
            if (lx * lx + ly * ly > 1 || cells.has(key(x, y))) continue;
            const l = -(x + 0.5 - m) / r * 0.6 - (y + 0.5 - m) / r * 0.8;
            cells.set(key(x, y), l > 0.45 ? C.K : l < -0.4 ? C.S : C.B);
        }
        const cv = document.createElement("canvas"); cv.width = cv.height = S;
        const g = cv.getContext("2d"), img = g.createImageData(S, S);
        const put = (x, y, c) => { if (x < 0 || y < 0 || x >= S || y >= S) return; const i = (y * S + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; };
        for (const k of cells.keys()) { const [x, y] = k.split(",").map(Number); for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cells.has(key(x + ox, y + oy))) put(x + ox, y + oy, C.O); }
        for (const [k, c] of cells) { const [x, y] = k.split(",").map(Number); put(x, y, c); }
        g.putImageData(img, 0, 0);
        return cv;
    }

    let dig = null;
    function digger() {
        if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return null;
        const cv = document.createElement("canvas");
        cv.className = "xm-dig"; cv.setAttribute("aria-hidden", "true");
        document.body.appendChild(cv); added.add(cv);
        const ctx = cv.getContext("2d");
        let W = 0, H = 0;
        const size = () => { W = cv.width = viewW(); H = cv.height = innerHeight; drawn = true; kick(); };
        const sp = { rest: shovelSprite([1, 1], false, false), right: shovelSprite([2, 1], true, true), left: shovelSprite([2, 1], false, true) };
        const chunks = [];
        for (let i = 0; i < 10; i++) chunks.push(chunkSprite(1.6 + (i % 5) * 0.75, i * 31 + 7));
        const root = document.documentElement;
        let px = -1, py = -1, over = false, down = false, dirn = 1, lastX = 0, lastY = 0, cutAt = 0, budget = 0;
        let raf = 0, lastT = 0, refillAcc = 0, drawn = false, dirty0 = Infinity, dirty1 = -1, stroke = null;
        const bits = [];   // { x, y, vx, vy, img, r } thrown chunks, and { powder } specks
        const live = () => drift && drift.cv.isConnected && drift.h && drift.top;
        const TAKES_CLICKS = "a,button,input,select,textarea,label,summary,[role=button],[role=link],[contenteditable='true'],[contenteditable='']";
        const busy = (el) => !el || el.nodeType !== 1 || !!el.closest(TAKES_CLICKS) || /\bpointer\b/.test(getComputedStyle(el).cursor);   // the site's own pointer is a picture, with "pointer" as its fallback
        // Is the pointer in the drift's snow (not above it), over nothing that takes a click?
        function onSnow(x, y, el) {
            if (!live()) return false;
            const r = drift.cv.getBoundingClientRect(), c = Math.round(x - r.left);
            if (c < 0 || c >= drift.w || y > r.bottom - 2) return false;
            if (!drift.h[c] || y < r.top + drift.top[c] - 1) return false;
            return !busy(el);
        }
        function show(v) {
            if (v === over) return;
            over = v;
            root.classList.toggle("xm-shovel", v);
            kick();
        }
        function markDirty(c) { if (c < dirty0) dirty0 = c; if (c > dirty1) dirty1 = c; }
        // One bite of the blade at (x, y): down to its lip, no more than a layer a pass.
        function cut(x, y) {
            if (!live()) return;
            const r = drift.cv.getBoundingClientRect(), Hc = drift.cv.height, w = drift.w;
            if (!drift.dug || drift.dug.length !== w) drift.dug = new Float32Array(w);
            if (!stroke || stroke.length !== w) stroke = new Float32Array(w);
            const c0 = Math.round(x - r.left), lip = Hc - 2 - (y - r.top) - 2;
            let took = 0, surf = Infinity;
            for (let c = c0 - DIG.BLADE - 5; c <= c0 + DIG.BLADE + 5; c++) {
                if (c < 0 || c >= w) continue;
                const cur = drift.h[c];
                if (cur <= 0) continue;
                const e = Math.abs(c - c0), f = e <= DIG.BLADE ? 1 : smooth((DIG.BLADE + 5 - e) / 5);
                const amt = (cur - Math.max(lip, cur - (DIG.STROKE - stroke[c]))) * f;
                if (amt <= 0.05) continue;
                drift.dug[c] += amt; stroke[c] += amt; drift.h[c] = Math.max(0, cur - amt);
                took += amt; surf = Math.min(surf, r.top + Hc - 2 - cur);
                markDirty(c);
            }
            if (!took) return;
            cutAt = performance.now();
            budget += took;
            // What came off goes back over your shoulder: chunks, and a little powder.
            // Not with reduced motion: the snow is cleared without the flying chunks (scan 18 Nov evening, open since the morning).
            if (reduceMq.matches) budget = 0;
            while (budget >= DIG.CHUNK) {
                budget -= DIG.CHUNK;
                const big = Math.random() < 0.35, img = chunks[Math.floor(Math.random() * (big ? 10 : 5))];
                bits.push({ x: x - dirn * 6, y: Math.min(y, surf) - 4, vx: -dirn * (70 + Math.random() * 170), vy: -(170 + Math.random() * 230), img, r: img.width / 2 });
                for (let k = 0; k < 6; k++) bits.push({ powder: true, x: x - dirn * 4, y: Math.min(y, surf) - 3, vx: -dirn * (40 + Math.random() * 160), vy: -(90 + Math.random() * 200), life: 0.5 + Math.random() * 0.5 });
            }
        }
        /* A chunk landing on the drift leaves a little snow where it lands, a
           low bump, which then slumps: no column ends up more than a pixel
           above both its neighbours, so heaps spread out rather than
           stacking into a spire where the throws keep landing. */
        function land(b, c) {
            const w = drift.w, d = drift.dug || (drift.dug = new Float32Array(w)), h = drift.h;
            const R = Math.max(6, Math.round(b.r * 3)), put = DIG.CHUNK * 0.15 / R;
            for (let k = -R; k <= R; k++) {
                const cc = c + k; if (cc < 0 || cc >= w) continue;
                const v = put * Math.cos(k / R * Math.PI / 2) ** 2;
                d[cc] -= v; h[cc] += v; markDirty(cc);
            }
            const lo = Math.max(1, c - R - 12), hi = Math.min(w - 2, c + R + 12);
            for (let pass = 0; pass < 6; pass++) for (let x = lo; x <= hi; x++) {
                if (!h[x]) continue;
                const e = (h[x] - Math.max(h[x - 1], h[x + 1]) - 1) * 0.5;
                if (e <= 0) continue;
                d[x] += e; h[x] -= e; d[x - 1] -= e / 2; h[x - 1] += e / 2; d[x + 1] -= e / 2; h[x + 1] += e / 2;
                markDirty(x - 1); markDirty(x + 1);
            }
        }
        function refill(dt) {
            const d = drift.dug, w = d.length;
            refillAcc += dt;
            if (refillAcc < 0.25) return;
            const step = refillAcc; refillAcc = 0;
            let lo = w, hi = -1;
            for (let x = 0; x < w; x++) if (d[x]) { if (x < lo) lo = x; hi = x; }
            if (hi < 0) { drift.dug = null; return; }
            lo = Math.max(0, lo - 3); hi = Math.min(w - 1, hi + 3);
            const rate = DIG.REFILL * (1 + 3 * storm) * step, mix = Math.min(1, 0.8 * step);
            const s = d.slice(lo, hi + 1);
            for (let x = lo; x <= hi; x++) {
                const i = x - lo, n = (s[Math.max(0, i - 2)] + s[Math.max(0, i - 1)] + s[Math.min(s.length - 1, i + 1)] + s[Math.min(s.length - 1, i + 2)]) / 4;
                let v = s[i] + (n - s[i]) * mix;               // the hole softens as it fills
                v = v > 0 ? Math.max(0, v - rate) : Math.min(0, v + rate * 0.5);
                d[x] = Math.abs(v) < 0.02 ? 0 : v;
            }
            markDirty(lo); markDirty(hi);
        }
        function frame(now) {
            raf = 0;
            // The window's size as it is now, not as the last resize event said (see the snowfall's frame).
            if (W !== viewW() || H !== innerHeight) { W = cv.width = viewW(); H = cv.height = innerHeight; drawn = true; }
            const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
            const ok = live();
            if (ok && drift.dug && !down) refill(dt);
            const r = ok ? drift.cv.getBoundingClientRect() : null;
            for (let i = bits.length - 1; i >= 0; i--) {
                const b = bits[i];
                b.vy += (b.powder ? 420 : 640) * dt; b.x += b.vx * dt; b.y += b.vy * dt;
                if (b.powder) { b.life -= dt; if (b.life <= 0) bits.splice(i, 1); continue; }
                if (b.y > H + 20 || b.x < -20 || b.x > W + 20) { bits.splice(i, 1); continue; }
                if (r && b.vy > 0) {
                    const c = Math.round(b.x - r.left);
                    if (c >= 0 && c < drift.w && b.y + b.r >= r.top + drift.top[c]) { land(b, c); bits.splice(i, 1); }
                }
            }
            if (ok && dirty1 >= 0) { paintDrift(dirty0, dirty1); dirty0 = Infinity; dirty1 = -1; }
            if (drawn) { ctx.clearRect(0, 0, W, H); drawn = false; }
            for (const b of bits) {
                if (b.powder) { ctx.globalAlpha = Math.min(1, b.life * 2) * 0.9; ctx.fillStyle = "#fff"; ctx.fillRect(Math.round(b.x), Math.round(b.y), 1, 1); ctx.globalAlpha = 1; }
                else ctx.drawImage(b.img, Math.round(b.x - b.r), Math.round(b.y - b.r));
                drawn = true;
            }
            if (over && px >= 0) {
                const s = down && now - cutAt < 260 ? (dirn > 0 ? sp.right : sp.left) : sp.rest;
                const X = Math.round(px - s.ox), Y = Math.round(py - s.oy);
                ctx.save();
                if (r) {
                    // The blade goes into the snow: nothing of it shows below the surface (or the cut it is making).
                    ctx.beginPath(); ctx.moveTo(X - 1, -1);
                    for (let x = X; x <= X + s.cv.width; x++) {
                        const c = Math.round(x - r.left);
                        const y = c >= 0 && c < drift.w && drift.h[c] ? Math.max(r.top + drift.top[c], py) + 3 : H + 1;
                        ctx.lineTo(x, y); ctx.lineTo(x + 1, y);
                    }
                    ctx.lineTo(X + s.cv.width + 1, -1); ctx.closePath(); ctx.clip();
                }
                ctx.drawImage(s.cv, X, Y);
                ctx.restore();
                drawn = true;
            }
            if (over || bits.length || (ok && drift.dug)) raf = requestAnimationFrame(frame);
        }
        function kick() { if (!raf) { lastT = 0; raf = requestAnimationFrame(frame); } }
        function move(e) {
            if (e.pointerType === "touch") return;
            const x = e.clientX, y = e.clientY;
            if (down) {
                if (Math.abs(x - lastX) > 0.5) dirn = x > lastX ? 1 : -1;
                // Bite along the way, so a quick sweep cuts a whole trench, not a row of holes.
                const n = Math.max(1, Math.ceil(Math.hypot(x - lastX, y - lastY) / 3));
                for (let i = 1; i <= n; i++) cut(lastX + (x - lastX) * i / n, lastY + (y - lastY) * i / n);
                lastX = x; lastY = y;
            } else show(onSnow(x, y, e.target));
            px = x; py = y;
            if (over) kick();
        }
        function press(e) {
            if (e.button !== 0 || e.pointerType === "touch" || !over) return;
            e.preventDefault();                 // no text selected, nothing focused
            down = true; lastX = px = e.clientX; lastY = py = e.clientY;
            if (stroke) stroke.fill(0);
            root.classList.add("xm-digging");
            cut(px, py); kick();
        }
        function release() {
            if (!down) return;
            down = false; root.classList.remove("xm-digging");
            if (stroke) stroke.fill(0);
            show(px >= 0 && onSnow(px, py, document.elementFromPoint(px, py)));
            kick();
        }
        function leave(e) { if (!e.relatedTarget && !down) show(false); }
        function scrolled() { if (!down && px >= 0) show(onSnow(px, py, document.elementFromPoint(px, py))); }
        size();
        addEventListener("pointermove", move, { passive: true });
        addEventListener("pointerdown", press);
        addEventListener("pointerup", release);
        addEventListener("pointercancel", release);
        addEventListener("blur", release);
        document.addEventListener("mouseout", leave);
        addEventListener("scroll", scrolled, { passive: true });
        addEventListener("resize", size);
        return {
            stop() {
                cancelAnimationFrame(raf);
                removeEventListener("pointermove", move); removeEventListener("pointerdown", press);
                removeEventListener("pointerup", release); removeEventListener("pointercancel", release); removeEventListener("blur", release);
                document.removeEventListener("mouseout", leave); removeEventListener("scroll", scrolled); removeEventListener("resize", size);
                root.classList.remove("xm-shovel", "xm-digging");
                cv.remove(); added.delete(cv);
            }
        };
    }

    /* ---------- THE SNOWED-IN MAZE (the background) ----------
       The owner's, first: "add Christmas Tree 1 and 2 into the background
       image ... make them look like they are actually within that maze. It
       must be random across the page and not just repeated tiling." Then, 26
       Oct: "have our own trees scattered around the maze background, that
       just have snow, no christmas decorations. Maybe some piles of snow etc
       on the maze background image too." And of the first go at that: "make
       them slightly bigger, and make them appear naturally embedded into the
       maze ... The floor heaps just look like random little blobs of snow,
       not naturally fallen snow, same for the snow on/in the maze too, it
       barely resembles snow. Top quality only."

       So the snow is not laid on the picture, it falls on the maze the
       picture shows. The tile is read for what each pixel is (a wall's top,
       its lit or its shaded face, an edge line, the floor, and how much light
       that floor gets), and then, like real snow:
         every wall's top carries a slab of it, a couple of pixels deep and
         never quite even, its crest catching the light, its front edge the
         slab's own side (lit over a lit face, in shade over a shaded one)
         and a soft lip hanging over the wall's face;
         every floor has a blanket of it, lit as the floor under it is lit,
         banked up into a drift against the foot of the wall behind, with a
         line of shade where the drift meets the wall.
       Thickness, drifts and lips wander with a smooth noise over the whole
       window, never per tile, so nothing repeats.

       And the trees are our own (conifer): built in three dimensions from
       whorls of drooping branches, each a run of needle sprays, lit from the
       maze's own side (the left), darker towards the trunk, with snow lying
       wherever a spray has open sky above it. Each stands on a corridor's
       floor, sunk in a little rise of the snow, with its shadow cast across
       the snow to the right.

       The snow and the shadows are drawn at the TILE'S scale, on the tile's own
       pixel grid (the page shows the 200px tile at 220px, smoothed), into one
       picture that is then shown exactly as the maze is: enlarged a tenth and
       smoothed. The trees go on top with pixels of their own (see conifer).

       IN the maze, not on it: every pixel knows how near the viewer it is,
       as the ground row it stands on (a wall's pixels stand where that wall
       meets the floor; a tree's where its own ground is), and the nearer
       wins. So a wall in front hides a tree's foot, the snow in front of a
       trunk covers its base, and a drift banks against the wall behind it. */
    const TILE_PX = 220, TILE_SRC = 200, K_TILE = TILE_PX / TILE_SRC;
    const TREE_ROOM = 6;          // the least clear floor round a tree's foot (in half-steps along a diagonal, tile pixels)
    const WALL_CLEAR = 14;        // page pixels up from a tree's foot to clear the tops of the walls beside it
    // How much of the day's light each keeps, before the page's own shade: snow on the ground, snow on a tree, needles, bark.
    const NIGHT = { g: 0.66, s: 0.88, f: 0.8, t: 0.8, o: 1 };
    // What each colour of the original tile is.
    const T_TOP = 1, T_LEFT = 2, T_RIGHT = 3, T_LINE = 4, T_FLOOR = 5;
    const TILE_KIND = { "85,55,30": T_TOP, "52,33,17": T_LEFT, "38,22,11": T_RIGHT, "0,0,0": T_LINE,
                        "31,19,10": T_FLOOR, "22,13,6": T_FLOOR, "35,25,18": T_FLOOR, "26,19,13": T_FLOOR };
    // How much light each floor colour shows: the open floor, the dithered half-shade, the shade beside a wall.
    const FLOOR_LIGHT = { "31,19,10": 1, "35,25,18": 0.72, "26,19,13": 0.5, "22,13,6": 0.22 };
    const SHADE = [[0, 0.792], [0.05, 0.7899], [0.10, 0.7771], [0.15, 0.748], [0.20, 0.7015], [0.25, 0.64], [0.30, 0.5685],
                   [0.35, 0.4935], [0.40, 0.422], [0.45, 0.3605], [0.50, 0.314], [0.55, 0.2849], [0.60, 0.2721], [0.65, 0.27], [1, 0.27]];
    function shadeAt(u) {
        for (let i = 1; i < SHADE.length; i++) if (u <= SHADE[i][0]) {
            const [u0, a0] = SHADE[i - 1], [u1, a1] = SHADE[i];
            return a0 + (a1 - a0) * (u - u0) / (u1 - u0);
        }
        return 0.27;
    }
    const loadImg = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
    const pixels = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height); };

    // Smooth value noise: a seeded lattice, eased between its points.
    function lattice(i, j, s) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + s) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function vnoise(x, y, s) {
        const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
        const a = lattice(i, j, s), b = lattice(i + 1, j, s), c = lattice(i, j + 1, s), d = lattice(i + 1, j + 1, s);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }

    /* The snow's colours, and the trees': cold, as moonlight is. Ramps from
       shade to light; a pixel's light (0..1) picks its step, with a 2x2
       ordered dither between steps, the way the maze's own floor is dithered. */
    const SNOW_RAMP = [[52, 78, 138], [78, 110, 172], [114, 148, 206], [158, 190, 234], [204, 224, 248], [236, 244, 255], [255, 255, 255]];
    const NEEDLE_RAMP = [[8, 22, 24], [14, 36, 34], [20, 52, 44], [30, 70, 54], [42, 90, 64], [60, 112, 76], [84, 136, 92]];
    const BARK_RAMP = [[34, 22, 18], [56, 38, 28], [82, 58, 40], [108, 78, 54]];
    const BAYER = [0, 0.5, 0.75, 0.25];
    function ramp(R, v, x, y) {
        const p = Math.max(0, Math.min(1, v)) * (R.length - 1) + (BAYER[(y & 1) * 2 + (x & 1)] - 0.375) * 0.9;
        return R[Math.max(0, Math.min(R.length - 1, Math.round(p)))];
    }

    /* A CONIFER (redrawn 4 Nov 2026, the owner's: the first ones were "distorted"
       and needed to sit in the maze properly). Two things caused it. Each was
       drawn on the tile's own pixel grid, dithered and flecked with grain, and
       the whole picture then enlarged by a tenth and smoothed, which turned
       the fine pattern into mush. And each crown was wider than the trench it
       stood in, so the walls in front sliced pieces out of it.

       So a tree now has pixels of its own, shown whole and never resampled
       (see drawTree), in flat shaded steps with no dither. Its boughs all hang
       above the height of the walls round it, so a crown passes over them
       and only the trunk, down in the trench, can go behind one, as it would.

       Built as a real one is: up a trunk, tiers of drooping boughs, each bough
       a run of needle strokes with a shelf of snow along its top, painted from
       the back and bottom of the tree to its front and top, as the maze's
       raised view sees them. Light from the maze's own side, the left.

       `scale` keeps its size in page pixels on any screen. Returns its pixels,
       which part of the tree each one is (for the night's grading), its foot
       (fx, fy), spread (R), height, and the row the walls' tops reach (crownY). */
    const TREE_NEEDLES = [[10, 26, 28], [15, 40, 37], [22, 58, 47], [33, 78, 57], [50, 102, 70], [78, 130, 88]];
    const TREE_SNOW = [[92, 124, 178], [140, 172, 222], [190, 214, 244], [230, 240, 252], [255, 255, 255]];
    const TREE_BARK = [[30, 20, 17], [52, 35, 26], [78, 54, 38], [104, 74, 50]];
    const TREE_OUTLINE = [5, 11, 15];
    const step = (R, v) => R[Math.max(0, Math.min(R.length - 1, Math.round(v * (R.length - 1))))];

    function conifer(seed, small, scale) {
        const rnd = prng(seed);
        const kind = small ? 0.84 + rnd() * 0.16 : rnd() * 0.84;
        const fir = kind < 0.45, sapling = kind >= 0.84;
        const Ht = Math.round((fir ? 92 + rnd() * 22 : sapling ? 48 + rnd() * 12 : 78 + rnd() * 18) * scale);
        const Rmax = Ht * (fir ? 0.25 : sapling ? 0.33 : 0.33) * (0.94 + rnd() * 0.12);
        // Clear of the walls either side: their tops stand about this high.
        const low = Math.round(WALL_CLEAR * scale + Rmax * 0.5);

        const P = 3, W = Math.ceil(Rmax * 2.5) + P * 2, H = Ht + Math.ceil(Rmax * 0.3) + P * 2 + 3;
        const ox = Math.round(W / 2), oy = P + Ht + 1;       // where the trunk meets the ground
        const rgb = new Uint8Array(W * H * 3), part = new Uint8Array(W * H);          // 0 nothing, then PARTS
        const PART = { f: 1, s: 2, t: 3, o: 4 };
        const set = (x, y, c, k) => {
            x = Math.round(x); y = Math.round(y);
            if (x < 0 || y < 0 || x >= W || y >= H) return;
            const i = y * W + x;
            rgb[i * 3] = c[0]; rgb[i * 3 + 1] = c[1]; rgb[i * 3 + 2] = c[2]; part[i] = PART[k];
        };

        // The trunk, a lit cylinder, on up into the crown.
        const rt = Math.max(1.1, Ht * 0.02);
        for (let y = oy - Math.round(Ht * 0.7); y <= oy; y++) for (let x = Math.floor(ox - rt); x <= ox + rt; x++) {
            const nx = (x + 0.5 - ox) / rt;
            if (Math.abs(nx) <= 1.05) set(x, y, step(TREE_BARK, 0.62 - nx * 0.55), "t");
        }

        // The crown's heart: deep shade, so a gap between boughs shows the inside of the tree, never through it.
        for (let y = oy - Math.round(Ht * 0.95); y <= oy - low + 2; y++) {
            const h = oy - y, rc = Rmax * 0.48 * Math.min(1, (Ht - h) / Math.max(1, Ht - low)) + 0.8;
            for (let x = Math.floor(ox - rc); x <= ox + rc; x++) set(x, y, TREE_NEEDLES[0], "f");
        }

        // The tiers, bottom to top, narrowing; each bough with its place in the raised view.
        const boughs = [];
        const gap = (fir ? 7.5 : 8.5) * Math.max(0.8, scale);
        const nT = Math.max(4, Math.round((Ht * 0.96 - low) / gap));
        const radiusAt = (f) => Rmax * Math.pow(1 - f, fir ? 0.92 : 0.82) + 3 * scale;
        for (let w = 0; w < nT; w++) {
            const f = w / nT;
            const y = low + (Ht * 0.97 - low) * f + (rnd() - 0.5) * 1.2;
            const R = radiusAt(f) * (0.92 + rnd() * 0.16);
            const n = Math.max(5, Math.round(5 + R * 0.34));
            const rot = rnd() * 6.283;
            const above = radiusAt(Math.min(0.999, (w + 1) / nT));
            for (let b = 0; b < n; b++) {
                const phi = rot + b * 6.283 / n + (rnd() - 0.5) * 0.4;
                // The skirt's front boughs are shorter, so the hem rounds off under the tree rather than ending in spikes.
                const len = R * (0.86 + rnd() * 0.22) * (1 - Math.max(0, Math.sin(phi)) * 0.42 * Math.max(0, 1 - f * 3));
                boughs.push({
                    phi, y, len, f, above,
                    // Foreshortened, one facing us would hang down as a long spike if it drooped as much.
                    droop: len * (0.34 + rnd() * 0.14) * (1 - f * 0.35) * (1 - Math.max(0, Math.sin(phi)) * 0.62),
                    thick: 1.3 + (R / Rmax) * 1.9,
                    snow: 0.9 + rnd() * 0.5,
                    tone: (rnd() - 0.5) * 0.14,
                    d: Math.sin(phi) * len * 0.87 + y * 0.5
                });
            }
        }
        boughs.sort((a, b) => a.d - b.d);

        const needles = (p) => {
            const cosp = Math.cos(p.phi), sinp = Math.sin(p.phi);
            const steps = Math.max(3, Math.round(p.len * 1.3));
            for (let s = 0; s <= steps; s++) {
                const t = s / steps, r = p.len * t;
                const cx = ox + cosp * r, cy = oy - (p.y - p.droop * t * t) + sinp * r * 0.5;
                // Lit on the side towards the light and towards us, deep near the trunk.
                const light = 0.42 - cosp * 0.2 + sinp * 0.12 + (t - 0.5) * 0.34 + p.tone;
                // Full to the end, then rounded off, so a bough stops in a spray and not a point.
                const span = (1.2 + (1 - t) * 1.2) * p.thick * 0.72 * (t > 0.86 ? Math.sqrt(Math.max(0.25, 1 - (t - 0.86) / 0.14)) : 1);
                // Sprays of needles off both sides of the bough, longest mid-way, swept out towards its tip.
                for (const side of [-1, 1]) {
                    const lenN = span * (0.75 + rnd() * 0.5);
                    const sweep = cosp * 0.8;
                    const tone = light + (side > 0 ? -0.1 : 0.04) + (rnd() - 0.5) * 0.2;
                    const c = step(TREE_NEEDLES, tone);
                    for (let q = 0; q <= lenN; q += 0.6) set(cx + sweep * q, cy + side * q * 0.9 + q * 0.3, c, "f");
                }
                set(cx, cy, step(TREE_NEEDLES, light - 0.1), "f");
            }
        };
        const shelf = (p) => {
            const cosp = Math.cos(p.phi), sinp = Math.sin(p.phi);
            if (p.f < 0.12 && sinp > 0.3 && Math.abs(cosp) < 0.6) return;
            const steps = Math.max(3, Math.round(p.len * 1.1));
            // Nearer the trunk the tier above shelters it; the snow lies where the bough reaches into the open.
            const open0 = Math.max(0.12 + Math.max(0, sinp) * 0.52, (p.above * 0.6) / Math.max(1, p.len));
            for (let s = 0; s <= steps; s++) {
                const t = s / steps;
                if (t < open0) continue;
                const fade = Math.min(1, (t - open0) * 4) * (t > 0.82 ? Math.sqrt(Math.max(0.3, 1 - (t - 0.82) / 0.18)) : 1);
                const noise = 0.75 + 0.45 * lattice(s, Math.round(p.phi * 40), seed);
                const ra = (0.6 + p.thick * 0.5) * p.snow * fade * noise;
                if (ra < 0.55) continue;
                const r = p.len * t;
                const cx = ox + cosp * r, cy = oy - (p.y - p.droop * t * t) + sinp * r * 0.5 - p.thick * 0.55;
                const rb = ra * 0.72;
                for (let y = Math.floor(cy - rb - 1); y <= cy + rb + 1; y++) for (let x = Math.floor(cx - ra - 1); x <= cx + ra + 1; x++) {
                    const nx = (x - cx) / ra, ny = (y - cy) / rb, q = 1 - nx * nx - ny * ny;
                    if (q <= 0) continue;
                    set(x, y, step(TREE_SNOW, 0.62 - nx * 0.34 - ny * 0.42 + Math.sqrt(q) * 0.14), "s");
                }
            }
        };
        for (const p of boughs) { needles(p); shelf(p); }

        /* The crown's top: it narrows on from the last tier into a soft round head
           with a little snow draped over it, not a spike or a post. */
        const topY = oy - Ht;
        const headH = 10 * scale, headW = 4.4 * scale;
        const edgeL = [], edgeR = [];
        for (let y = 0; y <= headH; y++) {
            const k = (y + 1) / (headH + 1);
            // Round at the very top, then running straight on down into the crown.
            const half = headW * Math.min(1, 0.42 + Math.sqrt(k) * 0.72) * k + 1 * scale * Math.sqrt(k);
            const wob = (lattice(y, 3, seed) - 0.5) * 0.9, wob2 = (lattice(y, 7, seed) - 0.5) * 0.9;
            edgeL[y] = -half + wob; edgeR[y] = half + wob2;
            for (let x = edgeL[y]; x <= edgeR[y]; x += 0.5) set(ox + x, topY + y, step(TREE_NEEDLES, 0.36 - (x / headW) * 0.26 + (lattice(Math.round(x * 2), y, seed) - 0.5) * 0.24), "f");
        }
        const drape = 4.4 * scale;
        for (let y = 0; y <= drape; y++) {
            const depth = drape - y;
            for (let x = Math.floor(edgeL[y]); x <= edgeR[y]; x++) {
                // The snow's lower edge is uneven, and thinner on the shaded side.
                const reach = drape * (0.7 + lattice(x, 11, seed) * 0.5) * (x > 0 ? 0.8 : 1);
                if (y <= reach) set(ox + x, topY + y, step(TREE_SNOW, 0.72 - (x / headW) * 0.32 - (y / drape) * 0.22 + depth * 0), "s");
            }
        }

        // Outlined in near-black, as every edge of the maze is.
        const edge = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (part[y * W + x]) continue;
            if ((x > 0 && part[y * W + x - 1]) || (x < W - 1 && part[y * W + x + 1]) || (y > 0 && part[(y - 1) * W + x]) || (y < H - 1 && part[(y + 1) * W + x])) edge[y * W + x] = 1;
        }
        for (let i = 0; i < W * H; i++) if (edge[i]) { rgb[i * 3] = TREE_OUTLINE[0]; rgb[i * 3 + 1] = TREE_OUTLINE[1]; rgb[i * 3 + 2] = TREE_OUTLINE[2]; part[i] = PART.o; }

        return { w: W, h: H, rgb, part, fx: ox, fy: oy, R: Rmax, height: Ht, crownY: oy - Math.round(WALL_CLEAR * scale), kind: fir ? "fir" : sapling ? "sapling" : "spruce" };
    }

    let bgTrees = null;
    /* Each call's own number (1 Dec 2026, the bug scan): the skin taken off and put on again while the pictures loaded let an
       older call carry on and draw a second canvas, whose listeners nothing ever removed. Only the newest call draws. */
    let treesGen = 0;
    async function backgroundTrees() {
        const gen = ++treesGen;
        /* Not on an iPhone or iPad: Safari there ignores a fixed background
           and scrolls the maze with the page, and snow pinned to the window
           would slide across its walls. */
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        if (ios) return;
        // The maze's shape from the original tile (every palette's tile is a recolouring of it), its colour from the one on show.
        const shown = (/url\(["']?([^"')]*MazeBG[^"')]*)["']?\)/.exec(getComputedStyle(document.body).backgroundImage) || [])[1];
        let maze, tint = [6, 20, 40];
        try {
            maze = pixels(await loadImg("/assets/img/MazeBG.png"));
            const t = pixels(await loadImg(shown || "/assets/img/MazeBG.png"));
            let r = 0, g = 0, b = 0;
            for (let i = 0; i < t.data.length; i += 4) { r += t.data[i]; g += t.data[i + 1]; b += t.data[i + 2]; }
            const k = t.data.length / 4; tint = [r / k, g / k, b / k];
        } catch (e) { if (!maze) return; }          // no maze, no snow: nothing else depends on it
        if (!on || gen !== treesGen) return;

        // What each tile pixel is, how much light a floor pixel gets, and how far down its wall meets the floor.
        const N = TILE_SRC, kindT = new Uint8Array(N * N), lightT = new Float32Array(N * N), footT = new Uint8Array(N * N);
        for (let i = 0; i < N * N; i++) {
            const d = maze.data, key = d[i * 4] + "," + d[i * 4 + 1] + "," + d[i * 4 + 2];
            kindT[i] = TILE_KIND[key] || T_LINE;
            lightT[i] = FLOOR_LIGHT[key] != null ? FLOOR_LIGHT[key] : 0.5;
        }
        // The floor's light, softened over its dither.
        const soft = new Float32Array(N * N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            let s = 0, n = 0;
            for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const j = ((y + b + N) % N) * N + ((x + a + N) % N); if (kindT[j] === T_FLOOR) { s += lightT[j]; n++; } }
            soft[y * N + x] = n ? s / n : 0.5;
        }
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            let k = 0;
            if (kindT[y * N + x] !== T_FLOOR) { k = 1; while (k < 90 && kindT[((y + k) % N) * N + x] !== T_FLOOR) k++; }
            footT[y * N + x] = k;
        }
        /* Which way each wall top runs: along one of the maze's two diagonals,
           two across for one down (1) or two across for one up (-1),
           whichever its top carries on further along. For the thaw's breaks,
           which follow the strip they are in. */
        const dirT = new Int8Array(N * N);
        const topT = (x, y) => kindT[(((y % N) + N) % N) * N + (((x % N) + N) % N)] === T_TOP;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            if (kindT[y * N + x] !== T_TOP) continue;
            const run = (dx, dy) => { let k = 0; while (k < 40 && topT(x + dx * (k + 1), y + dy * (k + 1))) k++; return k; };
            dirT[y * N + x] = run(2, 1) + run(-2, -1) >= run(2, -1) + run(-2, 1) ? 1 : -1;
        }
        const tileAt = (u, v) => (((v % N) + N) % N) * N + (((u % N) + N) % N);
        const kindAt = (u, v) => kindT[tileAt(u, v)];
        const isFloor = (u, v) => kindAt(Math.round(u), Math.round(v)) === T_FLOOR;
        // How near the viewer the maze is at (u, v): the ground row it stands on.
        const ground = (u, v) => v + footT[tileAt(u, v)];

        const cv = document.createElement("canvas");
        cv.className = "xm-bgtrees"; cv.setAttribute("aria-hidden", "true");
        document.body.prepend(cv);
        added.add(cv);

        /* Out from under the page's furniture. By the boxes things are drawn
           in, not by asking what is at a point: the archive's gate keeps the
           page hidden while this runs, and a hidden page answers "nothing". A
           box that fills most of the window is a container, not furniture. */
        const BLOCK = ".chrome-window, .modal, .site-header, .site-footer, .fellow-fansites, .side-drawer, h1, h2, p, a, button, img, input, select, iframe, [class*='card'], [class*='btn']";
        function furniture() {
            const W = innerWidth, H = innerHeight, out = [];
            document.querySelectorAll(BLOCK).forEach((e) => {
                if (e.closest(".xm-piece")) return;
                const r = e.getBoundingClientRect();
                if (!r.width || !r.height || r.width * r.height > W * H * 0.6) return;
                if (getComputedStyle(e).display === "none") return;
                out.push(r);
            });
            /* 20 Nov 2026, the scan: the trees are fixed to the window, the footer is not. Drawn at the top of
               a page, the trees took the bottom of the screen, and scrolled to the bottom the footer's links
               (the fellow fansites, the disclaimer) came up over them, hard to read in light mode. So the
               footer is kept clear where it will be once the page is scrolled all the way down too. */
            const rest = Math.max(0, document.documentElement.scrollHeight - H - scrollY);
            if (rest > 0) document.querySelectorAll(".site-footer, .fellow-fansites").forEach((e) => {
                const r = e.getBoundingClientRect();
                if (!r.width || !r.height || getComputedStyle(e).display === "none") return;
                const top = Math.max(0, r.top - rest), bottom = Math.min(H, r.bottom - rest);
                if (bottom > top) out.push({ left: 0, right: W, top, bottom });
            });
            return out;
        }
        const clearOf = (boxes, x0, y0, x1, y1) => !boxes.some((r) => x0 < r.right + 6 && x1 > r.left - 6 && y0 < r.bottom + 6 && y1 > r.top - 6);
        /* How much clear floor there is around (u, v) along the maze's own
           diagonals (two across for one down), in the tightest of the four
           directions. In a corridor that is the distance to the nearer side
           wall, so the best spot is the middle of the corridor. */
        const DIRS = [[2, 1], [-2, 1], [2, -1], [-2, -1]];
        function clearance(u, v) {
            let least = 99;
            for (const [du, dv] of DIRS) {
                let k = 0;
                while (k < 24 && isFloor(u + du * (k + 1) / 2, v + dv * (k + 1) / 2)) k++;
                least = Math.min(least, k);
            }
            return least;
        }
        // The middle of the corridor nearest (u, v), or null if there is none with `room` to stand in.
        function footing(u, v, room, reach) {
            let best = null, bestC = 0;
            for (let dv = -reach; dv <= reach; dv++) for (let du = -reach * 1.7; du <= reach * 1.7; du += 2) {
                const U = Math.round(u + du), V = Math.round(v + dv);
                if (!isFloor(U, V)) continue;
                const c = clearance(U, V) - Math.hypot(du, dv * 2) * 0.02;
                if (c > bestC) { bestC = c; best = [U, V]; }
            }
            return bestC >= room ? best : null;
        }

        function draw() {
            const W = innerWidth, H = innerHeight, dpr = window.devicePixelRatio || 1;
            // The picture, in tile pixels: one per pixel of the tile as the page lays it, from the window's corner.
            const SW = Math.ceil(W / K_TILE) + 2, SH = Math.ceil(H / K_TILE) + 2;
            const out = new ImageData(SW, SH), zb = new Float32Array(SW * SH).fill(-1e9);
            const rnd = prng(hash("trees:" + W + "x" + H)), sN = hash("snow:" + W + "x" + H);
            // Graded into the maze's night: some of its own colour, then the page's shade, which runs down the screen.
            const night = new Float32Array(SH);
            for (let v = 0; v < SH; v++) night[v] = 1 - shadeAt(Math.min(1, v * K_TILE / H)) * 0.95;
            /* LIGHT MODE (30 Oct 2026, the owner's: under it the trees "look too
               dark, and some are distorted"): the dark-mode bulb gives Frost a
               pale daytime page (html[data-light], css/theme-frostlight.css),
               and trees graded into the night sat on it as dark cut-outs, each
               with a near-black smear for a shadow. By day they take no night
               shade, lean to the ice instead of the night's blue, and are lifted
               (a gamma, so the snow goes white and the needles a living green
               while the outline stays the darkest thing); the shadow is a soft
               navy. Redrawn when the mode is switched (see the observer below). */
            const day = document.documentElement.hasAttribute("data-light");
            const hue = day ? [196, 220, 240] : tint;
            const lift = x => day ? 255 * Math.pow(Math.max(0, Math.min(255, x)) / 255, 0.62) : x;
            function paint(u, v, c, z, k, a) {
                if (u < 0 || v < 0 || u >= SW || v >= SH) return false;
                // Behind the maze's own nearer walls: hidden. Behind our nearer snow or tree: hidden.
                if (z < ground(u, v) - 0.5) return false;
                const i = v * SW + u;
                if (z < zb[i]) return false;
                zb[i] = z;
                const f = day ? 1 : (NIGHT[k] || 0.8) * night[v], d = i * 4;
                out.data[d] = lift((c[0] + (hue[0] - c[0]) * 0.08) * f);
                out.data[d + 1] = lift((c[1] + (hue[1] - c[1]) * 0.08) * f);
                out.data[d + 2] = lift((c[2] + (hue[2] - c[2]) * 0.08) * f);
                out.data[d + 3] = a == null ? 255 : a;
                return true;
            }

            // ---- where the trees stand (chosen first: the snow rises round their feet) ----
            const boxes = furniture();
            const want = Math.max(5, Math.min(22, Math.round(W * H / 90000)));
            /* A tree's own pixels: one art pixel a whole number of device pixels, on
               the device's grid, so the browser never resamples it. */
            const art = Math.max(1, Math.round(dpr)), toDev = K_TILE * dpr;
            const scale = dpr / art;
            const pool = { big: [], small: [] };
            for (let i = 0; i < 16; i++) pool.big.push(conifer(hash("tree:" + i), false, scale));
            for (let i = 0; i < 6; i++) pool.small.push(conifer(hash("sap:" + i), true, scale));
            const trees = [];
            for (let tries = 0; tries < want * 30 && trees.length < want; tries++) {
                const spot = footing(20 / K_TILE + rnd() * (SW - 40 / K_TILE), 90 / K_TILE + rnd() * (SH - 100 / K_TILE), TREE_ROOM, 12);
                if (!spot) continue;
                const [su, sv] = spot, X = su * K_TILE, Y = sv * K_TILE;
                if (trees.some((p) => Math.hypot(p.u - su, (p.v - sv) * 1.6) < 92)) continue;
                const sp = pool.big[Math.floor(rnd() * pool.big.length)];
                const halfW = sp.w * art / dpr / 2, tall = sp.h * art / dpr;
                if (!clearOf(boxes, X - halfW, Y - tall, X + halfW, Y + 8)) continue;
                trees.push({ u: su, v: sv, sp });
                if (rnd() < 0.3) {
                    const side = rnd() < 0.5 ? -1 : 1, near = footing(su + side * (20 + rnd() * 10), sv + 6 + rnd() * 6, 4, 6);
                    const sa = pool.small[Math.floor(rnd() * pool.small.length)];
                    if (near && Math.hypot(near[0] - su, near[1] - sv) > 14) trees.push({ u: near[0], v: near[1], sp: sa, small: true });
                }
            }
            // The little rise of snow round each trunk, as extra depth on the floor's blanket.
            const rise = (u, v) => {
                let r = 0;
                for (const t of trees) {
                    const du = (u - t.u) / (t.sp.R * 0.55), dv = (v - t.v) * 2 / (t.sp.R * 0.55);
                    const e = du * du + dv * dv;
                    if (e < 4) r += (1.4 + t.sp.R * 0.07) * Math.exp(-e * 1.4);
                }
                return r;
            };

            /* THAWING, EVENLY (the owner's, of the full cover: "felt it covered
               too much, have it melting away in places"; and of melting it in
               broad patches across the window: "looks horrific, it looks broken
               as if the background is just not loading properly"). So the thaw
               follows the maze, the same everywhere, never by region: the
               corridors' floors have thawed, all but the drifts banked against
               their walls and the snow round the trees' feet; the walls' tops
               keep their snow (or, with BREAKS, are broken here and there
               where it has begun to go). Every edge of what is left is a proper snow edge. */
            /* THAW: false is the full cover, every floor and every wall top
               snowed (the owner's, 26 Oct 2026, with the classic maze back
               under it: "with the normal snow (not thawing)"); true is the
               thaw below. Kept, so either is one word away. */
            const THAW = false;
            /* SNOW: false leaves the maze bare and keeps only the trees (the
               owner's, 26 Oct 2026: "For now, remove the snow and revert the
               background image to the frost colour; keep the trees though").
               true lays the floors' and the walls' snow below, all of it
               kept for when he wants it back. */
            const SNOW = false;
            const BREAKS = THAW ? 0.2 : 0;  // how much of the walls' tops has thawed through: 0 none; 0.2 is breaks here and there along every strip
            /* WHERE A WALL'S SNOW HAS MELTED THROUGH (the owner's, of round
               holes scattered over the tops: "closer to what I want, but it
               needs to look more natural and better quality"). A break follows
               the strip it is in: its noise runs along the strip's own diagonal
               and is stretched across it, so a break cuts the whole strip
               through, as snow on a ridge melts through, rather than a hole
               punched in the middle of it. And the strip's sides go first (they
               are the warm edges), by up to EDGE at the very side, so the snow
               either side of a break ends round, and a break narrows into the
               middle of the strip as it closes. The same everywhere: never by
               region. */
            const EDGE = 0.13, ALONG = 46, ACROSS = 44;
            const goneMap = new Uint8Array(SW * (SH + 14));
            if (BREAKS > 0) {
                const topish0 = (u, v) => { const k = kindAt(u, v); return k === T_TOP || (k === T_LINE && (kindAt(u - 1, v) === T_TOP || kindAt(u + 1, v) === T_TOP)); };
                for (let u = 0; u < SW; u++) for (let v = -6; v < SH + 7; v++) {
                    if (!topish0(u, v) || topish0(u, v - 1)) continue;
                    let b = v; while (topish0(u, b + 1)) b++;
                    for (let src = v; src <= b; src++) {
                        if (src < -6 || src >= SH + 8) continue;
                        const d = dirT[tileAt(u, src)] || dirT[tileAt(u - 1, src)] || dirT[tileAt(u + 1, src)] || 1;
                        // Along the strip and across it, in its own diagonal's terms.
                        const s = d > 0 ? 2 * u + src : 2 * u - src, n = d > 0 ? u - 2 * src : u + 2 * src;
                        const g = vnoise(s / ALONG, n / ACROSS, sN + 33 + (d > 0 ? 0 : 977));
                        const side = Math.min(src - v, b - src);
                        if (g < BREAKS + EDGE * Math.max(0, 1 - side / 2.5)) goneMap[(src + 6) * SW + u] = 1;
                    }
                    v = b;
                }
            }
            const topGone = (u, v) => u >= 0 && u < SW && v >= -6 && v < SH + 8 && goneMap[(v + 6) * SW + u] === 1;

            // ---- the snow on the floors: column by column, each run of floor a blanket banked against the wall behind ----
            for (let u = 0; SNOW && u < SW; u++) {
                for (let v = 0; v < SH; v++) {
                    if (kindAt(u, v) !== T_FLOOR || (v > 0 && kindAt(u, v - 1) === T_FLOOR)) continue;
                    let b = v; while (b + 1 < SH + 40 && kindAt(u, b + 1) === T_FLOOR) b++;
                    const a = v;
                    // How tall the wall behind is here: a drift climbs a quarter of the way up it at most.
                    let wall = 0; while (wall < 40 && kindAt(u, a - 1 - wall) !== T_FLOOR && kindAt(u, a - 1 - wall) !== T_TOP) wall++;
                    const bank = (0.4 + 2.6 * Math.pow(vnoise(u / 17, a / 9, sN + 3), 1.5)) * (0.55 + 0.45 * vnoise(u / 53, a / 27, sN + 4));
                    let top = Infinity;
                    // How far out from the wall the drift still lies, before the floor has thawed bare.
                    const reach = 0.8 + bank * 1.5;
                    const gone = (y) => THAW && y - a > reach && rise(u, y) < 0.25;
                    const depth = (y) => {
                        const base = 0.7 + 0.7 * vnoise(u / 31, y / 15, sN + 1) + rise(u, y);
                        return Math.min(base + bank * Math.exp(-(y - a) / 2.2), Math.max(1, wall * 0.25 + 0.5) + rise(u, y));
                    };
                    // From the back of the run to the front, so the nearer snow is laid last (and wins the depth test).
                    for (let y = a; y <= b; y++) {
                        if (gone(y)) continue;
                        // Where the snow stops, it is thinner: a melting edge sinks, it does not stand as a wall.
                        const edge = gone(y + 1);
                        const f = edge ? Math.min(1, depth(y)) : depth(y), s = Math.round(y - f);
                        const lightV = soft[tileAt(u, y)];
                        for (let r = s; r <= y; r++) {
                            if (r < 0 || r >= SH || y >= SH + 2) continue;
                            // Rising into a drift (r above the floor's back edge) the snow faces the viewer and is a little brighter.
                            const crest = r === s && r < a, onWall = r < a;
                            const tex = vnoise(u / 5, r / 2.5, sN + 7) - 0.5;
                            const v2 = 0.12 + lightV * 0.46 + (onWall ? 0.08 : 0) + (crest ? 0.16 : 0) + tex * 0.1 - (edge ? 0.08 : 0);
                            paint(u, r, ramp(SNOW_RAMP, v2, u, r), Math.min(y, SH + 40), "g");
                        }
                        top = Math.min(top, s);
                    }
                    // A line of shade on the wall where the drift meets it (on the wall's face only, never on an edge line).
                    const wk = kindAt(u, top - 1);
                    if (top < a && top - 1 >= 0 && (wk === T_LEFT || wk === T_RIGHT)) paint(u, top - 1, [0, 0, 0], a - 0.4, "o", 70);
                    v = b;
                }
            }

            // ---- the snow on the walls' tops: a slab on each run of top, its crest, its side, its lip ----
            // A top, and the edge line beside one: the slab rounds over the end of a wall as well as its front.
            const topish = (u, v) => { const k = kindAt(u, v); return k === T_TOP || (k === T_LINE && (kindAt(u - 1, v) === T_TOP || kindAt(u + 1, v) === T_TOP)); };
            for (let u = 0; SNOW && u < SW; u++) {
                for (let v = -6; v < SH + 6; v++) {
                    if (!topish(u, v) || topish(u, v - 1)) continue;
                    let b = v; while (topish(u, b + 1)) b++;
                    const a = v, z = ground(u, b);
                    const full = Math.max(1, Math.min(3, Math.round(1.1 + 1.6 * vnoise(u / 23, a / 11, sN + 11) - (vnoise(u / 7, a / 4, sN + 12) > 0.82 ? 1 : 0))));
                    // Which face the top's front edge stands over: the slab's side is lit or shaded as that face is.
                    let face = T_LEFT; for (let k = 1; k < 4; k++) { const c = kindAt(u, b + k); if (c === T_LEFT || c === T_RIGHT) { face = c; break; } }
                    const lit = face === T_LEFT;
                    /* Pixel by pixel along the run, back to front: each pixel of top
                       that still has snow lays its surface th rows up; where the
                       snow stops (the wall's edge, or melted ground in front) its
                       slab's side shows below its crest. Near a melted edge the
                       slab thins to a pixel, as a melting edge does. */
                    let prev = null;
                    for (let src = a; src <= b; src++) {
                        if (topGone(u, src)) { prev = null; continue; }
                        const nearGone = topGone(u, src - 2) || topGone(u, src + 2) || topGone(u - 2, src) || topGone(u + 2, src);
                        const th = nearGone ? 1 : full;
                        const front = src === b || topGone(u, src + 1), back = src === a || topGone(u, src - 1);
                        const side = topGone(u - 1, src) || topGone(u + 1, src);
                        const r0 = src - th;
                        let val = front ? 0.98 : back ? 0.7 : lattice(u, r0, sN + 16) > 0.994 ? 1 : 0.8 + (vnoise(u / 6, r0 / 3, sN + 13) - 0.5) * 0.12;
                        if (side && !front) val -= 0.14;            // the patch's end, turning away
                        paint(u, r0, ramp(SNOW_RAMP, val, u, r0), z, "g");
                        // Where the slab thins towards the front, no gap between its surface rows.
                        if (prev != null) for (let r = prev + 1; r < r0; r++) paint(u, r, ramp(SNOW_RAMP, 0.8, u, r), z, "g");
                        prev = r0;
                        if (front) for (let r = r0 + 1; r <= src; r++) {
                            // The slab's own side: over the wall's face, lit or shaded as the face is; over bare top, as the lit face.
                            const sv = (src === b ? (lit ? 0.6 : 0.36) : 0.5) - (r - r0 - 1) * 0.07;
                            paint(u, r, ramp(SNOW_RAMP, sv, u, r), z, "g");
                        }
                    }
                    // The lip: the slab's edge rolling over the wall's edge onto its face, wandering slowly, where the edge still has snow.
                    if (kindAt(u, b + 1) !== T_FLOOR && !topGone(u, b)) {
                        const lip = topGone(u - 1, b) || topGone(u + 1, b) ? 1 : 1 + Math.round(vnoise(u / 7, b / 11, sN + 14) * 1.15 - 0.15);
                        for (let k = 1; k <= lip; k++) paint(u, b + k, ramp(SNOW_RAMP, (lit ? 0.46 : 0.26) - k * 0.06, u, b + k), z, "g");
                    }
                    v = b;
                }
            }

            // ---- the trees, back to front, and their shadows across the snow ----
            trees.sort((p, q) => p.v - q.v);
            const stats = [];
            for (const t of trees) {
                const sp = t.sp, st = { x: Math.round(t.u * K_TILE), y: Math.round(t.v * K_TILE), hidden: 0, kind: sp.kind, height: sp.height };
                stats.push(st);
                // The shadow first (the snow in front of the trunk then covers its foot by the depth test alone): long and soft, to the right (the light is from the left), on the snow only.
                const sr = sp.R * 1.1;
                for (let dv = -Math.ceil(sr * 0.4); dv <= Math.ceil(sr * 0.4); dv++) for (let du = -2; du <= Math.ceil(sr * 2); du++) {
                    const U = t.u + du, V = t.v + dv, e = Math.pow((du - sr * 0.8) / (sr * 1.05), 2) + Math.pow(dv / (sr * 0.36), 2);
                    if (e > 1 || U < 0 || V < 0 || U >= SW || V >= SH || kindAt(U, V) !== T_FLOOR) continue;
                    const d = (V * SW + U) * 4, k = 1 - 0.32 * smooth(1 - e);
                    // On bare floor (no snow laid there), the shadow is a soft dark of its own over the maze.
                    if (!out.data[d + 3]) {
                        if (day) { out.data[d] = 34; out.data[d + 1] = 70; out.data[d + 2] = 118; out.data[d + 3] = Math.round(255 * (1 - k) * 0.55); continue; }
                        out.data[d] = 2; out.data[d + 1] = 5; out.data[d + 2] = 10; out.data[d + 3] = Math.round(255 * (1 - k) * 1.2); continue;
                    }
                    out.data[d] *= k; out.data[d + 1] *= k; out.data[d + 2] *= k * 0.96 + 0.04;
                }
            }

            // Shown as the maze is shown: enlarged a tenth, smoothed. Only the snow and the shadows are in this layer.
            const src = document.createElement("canvas"); src.width = SW; src.height = SH;
            src.getContext("2d").putImageData(out, 0, 0);
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
            cv.style.width = W + "px"; cv.style.height = H + "px";
            const ctx = cv.getContext("2d");
            ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "low";
            ctx.drawImage(src, 0, 0, SW * K_TILE * dpr, SH * K_TILE * dpr);

            /* The trees, whole and unresampled: each art pixel a square of device
               pixels. What stands in front of it in the maze keeps its pixels. */
            const PARTS = [null, "f", "s", "t", "o"];
            const drawTree = (t, st) => {
                const sp = t.sp, w = sp.w * art, h = sp.h * art;
                const X = Math.round(t.u * toDev) - sp.fx * art, Y = Math.round(t.v * toDev) - sp.fy * art;
                const img = ctx.createImageData(w, h), d = img.data;
                for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
                    const i = y * sp.w + x, k = PARTS[sp.part[i]];
                    if (!k) continue;
                    const u = Math.floor((X + (x + 0.5) * art) / toDev), v = Math.floor((Y + (y + 0.5) * art) / toDev);
                    // Only the trunk is low enough for a wall to hide; the crown stands above their tops.
                    if (y > sp.crownY && u >= 0 && v >= 0 && t.v < ground(u, v) - 0.5) { st.hidden++; continue; }
                    const row = Math.max(0, Math.min(SH - 1, v));
                    const f = day ? 1 : (NIGHT[k] || 0.8) * night[row];
                    const r = lift((sp.rgb[i * 3] + (hue[0] - sp.rgb[i * 3]) * 0.08) * f);
                    const g = lift((sp.rgb[i * 3 + 1] + (hue[1] - sp.rgb[i * 3 + 1]) * 0.08) * f);
                    const b = lift((sp.rgb[i * 3 + 2] + (hue[2] - sp.rgb[i * 3 + 2]) * 0.08) * f);
                    for (let ay = 0; ay < art; ay++) for (let ax = 0; ax < art; ax++) {
                        const p = ((y * art + ay) * w + x * art + ax) * 4;
                        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
                    }
                }
                const hold = document.createElement("canvas"); hold.width = w; hold.height = h;
                hold.getContext("2d").putImageData(img, 0, 0);
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(hold, X, Y);
            };
            trees.forEach((t, i) => drawTree(t, stats[i]));
            bgTrees.stats = stats;
        }
        bgTrees = { stats: [] };
        draw();
        let t = 0;
        const onResize = () => { clearTimeout(t); t = setTimeout(() => { if (on) draw(); }, 200); };
        addEventListener("resize", onResize);
        // Light mode switched on or off (the bulb): the trees change between night and day.
        let modeWatch = null;
        try { modeWatch = new MutationObserver(() => { if (on) draw(); }); modeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-light"] }); } catch (e) { modeWatch = null; }
        Object.assign(bgTrees, { stop() { removeEventListener("resize", onResize); clearTimeout(t); if (modeWatch) modeWatch.disconnect(); }, redraw: draw });
    }

    function decorateAll() {
        /* Not on the top bar alone either (1 Dec 2026, the owner's: snow on
           the opening view after picking Classic). A pass queued by the full
           skin's MutationObserver could land after stop() and the bar-only
           start(), with `on` true again, and snow the whole Classic page. */
        if (!on || barOnly) return;
        // Rows a re-render threw away: forget them (their pieces went with them).
        // And stop watching them (26 Oct 2026): the observer held every thrown-away row, snow and all, for the life of the page.
        for (const [el, rec] of hosts) if (!el.isConnected) { rec.pieces.forEach((p) => added.delete(p)); hosts.delete(el); if (ro) ro.unobserve(el); }
        for (const [el, st] of standIns) if (!el.isConnected) { st.stop(); st.box.remove(); added.delete(st.box); standIns.delete(el); }
        decorateHeader();
        decorateWindows();
        decorateRows();
        decorateOpening();
        decorateMisc();
    }

    /* The countdown, as a slide in the top bar's events ticker: from 1 Dec,
       "24 sleeps 'til Christmas!", down to one on Christmas Eve, then
       "Merry Christmas!" on the day; gone from the 26th. By the visitor's
       own calendar (or the preview's "Pretend it's"). Registered once, and
       silent whenever the skin is off. */
    function countdown() {
        if (!on) return null;
        const d = window.SkinWear && SkinWear.today ? SkinWear.today() : new Date();
        if (d.getMonth() !== 11 || d.getDate() > 25) return null;
        const sleeps = 25 - d.getDate();
        if (sleeps === 0) return { key: "xmas-countdown", title: "Merry Christmas!", when: "From all the Maze Rats" };
        return {
            key: "xmas-countdown",
            title: sleeps + (sleeps === 1 ? " sleep" : " sleeps") + " 'til Christmas!",
            when: sleeps === 1 ? "It's Christmas Eve!" : "Christmas Day, 25 Dec"
        };
    }
    (window.HeaderTickerExtras = window.HeaderTickerExtras || []).push(countdown);

    // What the skin costs a frame, in milliseconds (smoothed): SiteSkins.xmas.cost().
    const cost = { snow: 0, lights: 0 };

    /* IN THE HOMEPAGE'S GAME WINDOW (/fallinfurni/play?embed=1, html.ff-embed)
       the page shows the game's stage and nothing else, and the page around
       the window already has the snow, the lights and the trees. So there the
       skin is its attribute and its palette (js/skin-wear.js) and draws
       nothing: no hidden layers costing the game frames. */
    const embedded = () => document.documentElement.classList.contains("ff-embed");

    /* REDUCED MOTION, FOLLOWED (27 Oct 2026, the bug scan), as the
       Halloween skin does: it was read once, as the pieces were made, so
       turning it on with the page open kept the snowfall and the breathing
       lights until a reload, and turning it off never brought them. Now the
       snowfall goes and the lights rest at their still frame, or both start
       again, as the setting changes. */
    function onMotion() {
        if (!on || embedded()) return;
        if (reduceMq.matches) {
            if (snow) snow.stop(); snow = null;
            clearTimeout(rafId); rafId = 0;
            const hd = document.querySelector(".site-header");
            if (hd && hd.__xmPaint) hd.__xmPaint(null);
        } else {
            if (!snow && !barOnly) snowfall();
            lightsClock();
        }
    }
    // A turned phone or a resized window: the tab icons' caps are checked against their new size.
    let rzTimer = 0;
    function onResize() { clearTimeout(rzTimer); rzTimer = setTimeout(() => { if (on) capIcons(); }, 150); }
    /* The top bar's ticker is told the countdown has come or gone (27 Oct
       2026): it asks HeaderTickerExtras only every ten seconds, so the first
       slide was whatever came before this skin had started. */
    const tellTicker = () => { try { document.dispatchEvent(new CustomEvent("mazerats:ticker-extras")); } catch (e) { /* the next turn shows it */ } };

    /* THE TOP BAR ONLY (20 Nov 2026, the owner's: Classic picked on the Style
       tab while Christmas is on keeps the Christmas top bar, "with it's
       festoon lights"). js/skin-wear.js sets html[data-skin-bar="xmas"] and
       starts this with { bar: true }: the lights and their glow, the holly
       on the logo and the countdown slide, and nothing else. */
    let barOnly = false;
    function start(opts) {
        if (on) return;
        on = true;
        barOnly = !!(opts && opts.bar);
        tellTicker();
        if (embedded()) return;
        if (barOnly) {
            reduceMq.addEventListener("change", onMotion);
            ro = new ResizeObserver((entries) => {
                entries.forEach((e) => resized.add(e.target));
                clearTimeout(roTimer);
                roTimer = setTimeout(() => { const els = [...resized]; resized.clear(); els.forEach((el) => redraw(el)); }, 120);
            });
            decorateHeader();
            // A late font moves the logo: the holly is placed once more when things settle.
            timers.push(setTimeout(() => { const hd = document.querySelector(".site-header"); if (on && hd) { const rec = hosts.get(hd); if (rec) { rec.width = -1; redraw(hd); } } }, 1500));
            return;
        }
        reduceMq.addEventListener("change", onMotion);
        addEventListener("resize", onResize);
        /* Every host that changed size in the 120ms is redrawn (26 Oct 2026):
           each callback used to replace the last one's list, so a row that
           resized a moment before a window did kept snow drawn for its old
           width. */
        ro = new ResizeObserver((entries) => {
            entries.forEach((e) => resized.add(e.target));
            clearTimeout(roTimer);
            roTimer = setTimeout(() => { const els = [...resized]; resized.clear(); els.forEach((el) => redraw(el)); }, 120);
        });
        // New rows and opened windows, decorated as they arrive (batched to a frame).
        pendingPass = 0;
        /* Not for our own nodes, nor for a style change that only MOVES an
           element (26 Oct 2026). Dragging the console, the Fallin' Furni window
           or Pura Panic's sets left and top on every pointermove, and its
           stand-in is copied after it (standIn), and each of those re-ran the
           whole decoration pass mid-drag. A stand-in follows its window by
           itself; a change of size is the ResizeObserver's. Anything else in
           the style (display, visibility, a width) still counts. */
        const ours = (n) => n.classList && (n.classList.contains("xm-piece") || n.classList.contains("xm-standin"));
        const MOVE_ONLY = /(?:^|;)\s*(?:left|top|right|bottom|transform|translate|z-index|cursor|will-change)\s*:[^;]*/gi;
        const unmoved = (s) => String(s || "").replace(MOVE_ONLY, "").replace(/[\s;]+/g, "");
        const movedOnly = (r) => r.attributeName === "style" && unmoved(r.oldValue) === unmoved(r.target.getAttribute("style"));
        mo = new MutationObserver((records) => {
            if (pendingPass || records.every((r) => r.type === "childList"
                ? [...r.addedNodes, ...r.removedNodes].every(ours)
                : ours(r.target) || movedOnly(r))) return;
            pendingPass = requestAnimationFrame(() => { pendingPass = 0; decorateAll(); });
        });
        mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["class", "style", "hidden"] });
        decorateAll();
        snowfall();
        // Nothing to dig on the atlas, where no snow settles (1 Dec 2026, the bug scan).
        dig = NO_GROUND ? null : digger();
        // After the windows are up, so it can tell where they are.
        timers.push(setTimeout(backgroundTrees, 600));
        // A late font or a late list: one more pass once things settle.
        timers.push(setTimeout(decorateAll, 1500));
        /* And a light look every two seconds for windows and rows that came
           since: a window can finish opening (the game's does) after the last
           change to the page that would have prompted one. */
        timers.push(setInterval(() => { if (on && !document.hidden) { decorateWindows(); decorateRows(); decorateOpening(); capIcons(); standIns.forEach((v) => v.sync()); } }, 2000));
    }

    function stop() {
        if (!on) return;
        on = false;
        barOnly = false;
        fallen = 0; footerDepth = FOOTER_START; drift = null;
        document.querySelectorAll(".xm-snowed").forEach((p) => p.classList.remove("xm-snowed"));
        if (mo) mo.disconnect(); if (ro) ro.disconnect();
        mo = ro = null;
        // And the pass it had already queued (see decorateAll).
        cancelAnimationFrame(pendingPass); pendingPass = 0;
        clearTimeout(roTimer); resized.clear();
        reduceMq.removeEventListener("change", onMotion);
        removeEventListener("resize", onResize); clearTimeout(rzTimer);
        clearTimeout(rafId); rafId = 0;
        if (snow) snow.stop(); snow = null;
        if (dig) dig.stop(); dig = null;
        if (bgTrees) bgTrees.stop(); bgTrees = null;
        timers.splice(0).forEach((t) => { clearTimeout(t); clearInterval(t); });
        added.forEach((n) => n.remove()); added.clear();
        hosts.forEach((rec, el) => { delete el.__xmPaint; }); hosts.clear();
        document.querySelectorAll(".chrome-nav-icon").forEach((im) => { delete im.__xm; delete im.__xmAt; delete im.__xmCap; });
        // And no empty style="" left where there was none (18 Nov 2026, the bug scan).
        const tidy = (el) => { if (el.getAttribute("style") === "") el.removeAttribute("style"); };
        madeRelative.forEach((el) => { el.style.position = ""; tidy(el); }); madeRelative.clear();
        madeIsolated.forEach((el) => { el.style.isolation = ""; tidy(el); }); madeIsolated.clear();
        lifted.forEach((v, el) => { el.style.translate = v.was; tidy(el); }); lifted.clear();
        standIns.forEach((v) => v.stop()); standIns.clear();
        tellTicker();
    }

    (window.SiteSkins = window.SiteSkins || {}).xmas = {
        start, stop,
        // A blizzard now, for trying it out (the console: SiteSkins.xmas.blizzard()).
        blizzard: () => { if (snow) snow.blizzard(); },
        cost: () => ({ snow: +cost.snow.toFixed(2), lights: +cost.lights.toFixed(2), holes: cost.holes }),
        // The footer drift as it will be after this many seconds of gentle snow (for trying it out).
        grow: (secs) => { fallen += secs * FOOTER_RATE; settle(0); return footerDepth; },
        // Where the background trees stood (and which kind each is), and how much of each a nearer wall hid.
        trees: () => (bgTrees ? bgTrees.stats : []),
        // The art, for tools and previews.
        art: { snowCap, icicles, paneSnow, santaHat, festoon, holly, boxTop, conifer }
    };
})();
