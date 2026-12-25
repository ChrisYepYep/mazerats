"""Which rooms stand for each maze in the rebuild (25 Dec 2026).

Scores every cut-out room of every maze (whole room in shot, a good size,
full of colour) and writes the best four, best first, to
rebuild-site/picks.json. FIXED below holds the ones chosen by hand, by the
room's place in the maze's gallery (from 1). Also draws a sheet of them all.

    python tools/rebuild-picks.py <pictures folder> <sheet.png>

The pictures folder is the work folder rebuild-cutouts.py used.
"""
import colorsys, hashlib, json, os, sys, urllib.request
from PIL import Image, ImageDraw, ImageFont, ImageStat
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK, SHEET = sys.argv[1], sys.argv[2]
SITE = os.path.join(ROOT, "rebuild-site")
IDX = json.load(open(os.path.join(SITE, "cut", "index.json")))
FIXED = {
    "a-short-maze": [23, 7, 22],
    "100-confused-maze": [1, 8, 12, 9],
    "a-horrible-maze": [13, 7, 11, 1],
    "andrejs-hard-maze": [5, 8, 6, 2],
    "anniversary-maze": [16, 20, 23, 1],
    "boahs-maze": [7, 1, 11, 4],
    "christmas-maze": [5, 3, 1],
    "das-awesome-maze": [1, 8, 14, 4],
    "doors-of-mystery": [8, 9, 10],
    "element-maze": [7, 4, 3, 2],
    "funky-maze": [3, 5, 1, 7],
    "halloween-2024": [14, 13, 6, 9],
    "illusion-maze": [20, 4, 9, 6],
    "kn0ck-kn0ck-maze-origins-v0-0": [5, 1, 3, 2],
    "kn0ck-kn0ck-maze-origins-v1-0": [1, 6, 5, 4],
    "kn0ck-kn0ck-maze-origins-v2-0": [6, 5, 4, 2],
    "labyrinth-of-reflection": [2, 7, 12, 11],
    "liminal-labyrinth": [17, 3, 9, 25],
    "maze-empire": [17, 42, 34, 40],
    "maze-quest": [2, 3, 1, 7],
    "old-school-maze": [1, 2, 4],
    "original-maze": [15, 8, 3, 17],
    "hallway": [1, 6, 5, 4],
    "star-maze": [1, 5, 6, 3],
    "temu-maze": [1, 7, 4],
    "the-hustle-maze": [9, 8, 4, 5],
    "the-little-maze": [20, 12, 4, 48],
    "the-nuts-with-friends-maze": [5, 3, 4, 6],
    "the-secret-maze": [2, 1],
    "the-trip": [1],
    "theme-maze": [15, 14, 16, 19],
    "twister-maze": [1, 5, 7, 9],
    "valentines-maze": [1, 2],
    "vermins-vault": [7, 6, 2, 5],
    "spheals-mansion-maze": [5, 2, 1, 4],
    "tutorial-maze": [2, 13, 1, 6]
}
# Mazes whose other cut-outs have a lamp's dark glow or a stray window in them.
ONLY = {"the-trip", "the-secret-maze", "christmas-maze", "doors-of-mystery", "a-short-maze", "temu-maze", "old-school-maze"}
ident = lambda s: hashlib.sha1(s.encode()).hexdigest()[:12]
def where(s):
    p = os.path.join(WORK, ident(s))
    return p if os.path.exists(p) else os.path.join(ROOT, s.lstrip("/"))
def room(s):
    w, h, i, x, y, bw, bh = IDX[s]
    im = Image.open(where(s)).convert("RGB").crop((x, y, x + bw, y + bh)).convert("RGBA")
    m = Image.open(os.path.join(SITE, "cut", i + ".png")).convert("RGBA").getchannel("A"); im.putalpha(m); return im, m
def score(s):
    w, h, i, x, y, bw, bh = IDX[s]; im, m = room(s)
    if bw < 260 or bh < 180: return 0
    im2 = im.convert("RGB").resize((90, 90)); m2 = m.resize((90, 90))
    px = [p for p, a in zip(im2.getdata(), m2.getdata()) if a > 128]
    hs = [colorsys.rgb_to_hsv(*[c / 255 for c in p]) for p in px]
    sat = sum(q[1] * q[2] for q in hs) / len(hs); val = sum(q[2] for q in hs) / len(hs)
    hues = len({int(q[0] * 12) for q in hs if q[1] > .25 and q[2] > .25})
    fill = len(px) / 8100; edge = sum((x <= 1, y <= 1, x + bw >= w - 1, y + bh >= h - 1)); ar = bw / bh
    detail = ImageStat.Stat(im2.convert("L"), m2).stddev[0] / 60
    return (sat * 1.2 + min(val, .6) + hues * .05 + min(detail, 1) * .6 + (.4 if .45 < fill < .8 else 0) + min(bw * bh, 900000) / 1800000) * (.55 ** edge) * (1 if 1 < ar < 2.3 else .6)
rooms = json.load(urllib.request.urlopen("http://localhost:8888/.netlify/functions/rooms", timeout=60))["rooms"]
picks, cells = {}, []
for r in sorted(rooms, key=lambda r: r["name"].strip("ª* [Õ").lower()):
    g = [p["image"] for p in r.get("gallery") or [] if p.get("image")]
    c = [s for s in g if len(IDX.get(s, [])) > 2]
    far = [(r.get(k) or {}).get("image") for k in ("entrance", "finish")]
    order = sorted(c, key=score, reverse=True) or [s for s in far if len(IDX.get(s, [])) > 2]
    fix = [g[n - 1] for n in FIXED.get(r["slug"], [])]
    best = fix if r["slug"] in ONLY else fix + [s for s in order if s not in fix]
    picks[r["slug"]] = best[:4]; cells.append((r, best[:4], [g.index(s) + 1 if s in g else 0 for s in best[:4]]))
json.dump(picks, open(os.path.join(SITE, "picks.json"), "w"), indent=1)
F = lambda n: ImageFont.truetype("arialbd.ttf", n)
C, W, H = 6, 400, 330; R = -(-len(cells) // C); sh = Image.new("RGB", (C * W + 40, R * H + 40), "#2e2418"); d = ImageDraw.Draw(sh)
for k, (r, b, ns) in enumerate(cells):
    x, y = 20 + k % C * W, 20 + k // C * H
    d.rounded_rectangle((x + 6, y + 6, x + W - 6, y + H - 6), 14, "#554736", "#000", 2)
    if b and "--four" not in sys.argv:
        im, _ = room(b[0]); f = min(370 / im.width, 240 / im.height); im = im.resize((int(im.width * f), int(im.height * f)), Image.LANCZOS); sh.paste(im, (x + (W - im.width) // 2, y + 16 + (240 - im.height) // 2), im)
    for j, s in enumerate(b if "--four" in sys.argv else []):
        im, _ = room(s); im.thumbnail((185, 118)); sh.paste(im, (x + 12 + j % 2 * 190, y + 14 + j // 2 * 122), im); d.text((x + 14 + j % 2 * 190, y + 14 + j // 2 * 122), str(ns[j]), "#ffc914", F(16))
    if not b: d.text((x + 100, y + 120), "no cut-out, uses a photo", "#cdac7e", F(16))
    t = "".join(ch for ch in r["name"] if ch not in "ªÕ*").replace("[  ]", "").strip()
    d.text((x + W // 2, y + 276), t[:34], "#f5ecd8", F(20), anchor="mm"); d.text((x + W // 2, y + 302), ("room %d of %d" % (ns[0], len([p for p in r.get("gallery") or [] if p.get("image")])) if ns and ns[0] else "the way in"), "#cdac7e", F(16), anchor="mm")
sh.save(SHEET); print(len(cells), [r["slug"] for r, b, _ in cells if not b])
