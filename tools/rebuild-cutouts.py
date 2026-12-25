"""Cut-out outlines for the rebuild's room pictures (25 Dec 2026).

For every room picture in the archive it works out which pixels are the room
and which are the black around it, and saves that as a small black-and-white
mask in rebuild-site/cut/. The page lays the mask over the site's own picture, so
the picture itself is never copied, recoloured or resaved. A picture with no
black round it gets no mask and stays a rounded picture.

    python tools/rebuild-cutouts.py [work folder] [site address]

Only new pictures are fetched and cut. Reads the site, never writes to it.
"""
import concurrent.futures as cf, hashlib, json, os, sys, urllib.parse, urllib.request
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, ".claude", "cutouts-work")
SITE = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:8888"
OUT = os.path.join(ROOT, "rebuild-site", "cut")
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)

def ident(src): return hashlib.sha1(src.encode()).hexdigest()[:12]

def fetch(src):
    p = os.path.join(WORK, ident(src))
    if os.path.exists(p) and os.path.getsize(p): return p
    if src.startswith("http"): url = src
    elif src.startswith("/"): url = SITE + src
    else:
        local = os.path.join(ROOT, src)
        if os.path.exists(local): return local
        url = SITE + "/" + urllib.parse.quote(src)
    for _ in range(3):
        try:
            data = urllib.request.urlopen(url, timeout=60).read()
            with open(p, "wb") as f: f.write(data)
            return p
        except Exception as e: err = e
    print("could not fetch", src, err); return None

def cut(path):
    """(width, height, mask or None)"""
    im = Image.open(path).convert("RGB"); w, h = im.size
    r, g, b = im.split()
    lit = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v > 10 else 0)
    m = lit.filter(ImageFilter.MaxFilter(7))
    best = None
    for fx, fy in ((.5, .6), (.5, .5), (.45, .7), (.6, .55), (.35, .5), (.65, .5)):
        x, y = int(w * fx), int(h * fy)
        while x < w - 1 and m.getpixel((x, y)) == 0: x += 1
        if m.getpixel((x, y)) == 0: continue
        q = m.copy(); ImageDraw.floodfill(q, (x, y), 128); c = q.histogram()[128]
        if best is None or c > best[0]: best = (c, q)
        if c > w * h * .12: break
    if not best or best[0] < w * h * .03: return w, h, None
    p = Image.new("L", (w + 4, h + 4), 0)
    p.paste(best[1].point(lambda v: 255 if v == 128 else 0), (2, 2)); ImageDraw.floodfill(p, (0, 0), 77)
    a = p.point(lambda v: 0 if v == 77 else 255).filter(ImageFilter.MinFilter(5)).crop((2, 2, w + 2, h + 2))
    box = a.getbbox()
    if not box: return w, h, None
    # A room stands in black, so the corners of its box are empty. One that
    # fills them is a cropped screenshot, which has no outline to cut.
    x0, y0, x1, y1 = box; bw, bh = x1 - x0, y1 - y0; k = 0
    for cx, cy in ((x0, y0), (x1 - bw // 8, y0), (x0, y1 - bh // 8), (x1 - bw // 8, y1 - bh // 8)):
        c = a.crop((cx, cy, cx + bw // 8, cy + bh // 8)); k += c.histogram()[0] > .55 * c.size[0] * c.size[1]
    low = sum(1 for cx in (x0, x1 - bw // 8) if a.crop((cx, y1 - bh // 8, cx + bw // 8, y1)).histogram()[0] > .55 * (bw // 8) * (bh // 8))
    if k < 2 or low < 2: return w, h, None
    return w, h, a

def main():
    get = lambda n: json.load(urllib.request.urlopen(SITE + "/.netlify/functions/" + n, timeout=60))["rooms"]
    want = {}
    for kind in ("rooms", "events"):
        for r in get(kind):
            pics = [g.get("image") for g in r.get("gallery") or []]
            pics += [(r.get(k) or {}).get("image") for k in ("entrance", "finish")]
            for s in pics:
                if s and not s.lower().split("?")[0].endswith((".mp4", ".webm")): want[s] = 1
    idxp = os.path.join(OUT, "index.json")
    old = json.load(open(idxp)) if os.path.exists(idxp) and "--all" not in sys.argv else {}
    todo = [s for s in want if s not in old]
    print(len(want), "pictures,", len(todo), "to cut")
    with cf.ThreadPoolExecutor(6) as ex: paths = dict(zip(todo, ex.map(fetch, todo)))
    index = {s: old[s] for s in want if s in old}
    for s in todo:
        if not paths[s]: continue
        try: w, h, a = cut(paths[s])
        except Exception as e: print("could not read", s, e); continue
        if a is None: index[s] = [w, h]; continue
        x0, y0, x1, y1 = a.getbbox(); i = ident(s)
        # transparent where there is no room; the page uses it as a CSS mask
        c = a.crop((x0, y0, x1, y1)); g = Image.new("P", c.size, 0); g.putpalette([0, 0, 0, 0, 0, 0])
        g.paste(1, mask=c); g.save(os.path.join(OUT, i + ".png"), bits=1, transparency=bytes([0, 255]), optimize=True)
        index[s] = [w, h, i, x0, y0, x1 - x0, y1 - y0]
    json.dump(index, open(idxp, "w"), separators=(",", ":"))
    keep = {v[2] + ".png" for v in index.values() if len(v) > 2}
    for f in os.listdir(OUT):
        if f.endswith(".png") and f not in keep: os.remove(os.path.join(OUT, f))
    print(sum(len(v) > 2 for v in index.values()), "cut out,", sum(len(v) == 2 for v in index.values()), "left as pictures")

main()
