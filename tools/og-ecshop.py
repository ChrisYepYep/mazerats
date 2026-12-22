"""EC SHOP share picture, 1200x630: a cream Habbo floor crowded with coloured rares
(dragon lamps, ice cream machines, fans, elephants) running through the colours left
to right, with a dark band across the middle carrying the title. Same layout as the
Habbo Pets card."""
import sys, os, glob, colorsys, random
from PIL import Image, ImageDraw, ImageFont

ART, OUT = sys.argv[1], sys.argv[2]
W, H, S = 1200, 630, 2          # canvas, pixel scale for the art
random.seed(7)

def load(pattern):
    return [Image.open(f).convert("RGBA") for f in sorted(glob.glob(os.path.join(ART, pattern)))]

kinds = {
    "dragon": load("rare_dragonlamp_*_s1.png"),
    "icecream": load("rare_icecream_*_s0.png"),
    "fan": load("rare_fan_*_s0.png"),
    "elephant": load("rare_elephant_statue_*_s0.png"),
}

def hue_of(im):
    """Mean hue of the saturated pixels; greys get None."""
    xs = ys = n = 0.0
    sat_sum = 0.0
    px = list(im.get_flattened_data()) if hasattr(im, "get_flattened_data") else list(im.getdata())
    import math
    for r, g, b, a in px:
        if a < 200: continue
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s < 0.35 or v < 0.25: continue
        xs += math.cos(h * 2 * math.pi); ys += math.sin(h * 2 * math.pi); n += 1
    total = sum(1 for p in px if p[3] >= 200)
    if n < total * 0.25: return None
    h = (math.atan2(ys, xs) / (2 * math.pi)) % 1
    return h

pool = []
for kind, ims in kinds.items():
    for im in ims:
        h = hue_of(im)
        big = im.resize((im.width * S, im.height * S), Image.NEAREST)
        pool.append({"kind": kind, "hue": h, "im": big})

# Order across the card: warm reds and oranges, yellow, greens, teal, blue, purple, pink, then greys.
def order_key(p):
    h = p["hue"]
    if h is None: return 1.2
    return (h + 0.04) % 1.0   # pinks (just under 1) stay after purple, reds lead

pool.sort(key=order_key)

# ---- the floor ----
img = Image.new("RGBA", (W, H), (226, 214, 186, 255))
d = ImageDraw.Draw(img)
TW, TH = 64 * S, 32 * S
grout = (208, 194, 163, 255)
for row in range(-2, H // (TH // 2) + 4):
    for col in range(-2, W // TW + 3):
        cx = col * TW + (TW // 2 if row % 2 else 0)
        cy = row * (TH // 2)
        pts = [(cx, cy - TH // 2), (cx + TW // 2, cy), (cx, cy + TH // 2), (cx - TW // 2, cy)]
        d.line(pts + [pts[0]], fill=grout, width=2)

# ---- the rares ----
# One per tile on a staggered grid, each picking the pool sprite nearest in colour
# order to where it stands across the card, varying the kind as it goes.
spots = []
# A staggered crowd: 170px apart across, 92px between rows, each row half a step
# along from the last, so they interleave with floor between, like the pets.
for k in range(-2, H // 92 + 5):
    for col in range(-1, W // 170 + 2):
        cx = col * 170 + (85 if k % 2 else 0) + random.randint(-10, 10)
        cy = k * 92 + random.randint(-6, 6)
        spots.append((cy, cx))
spots.sort()
n = len(pool)
last_kind = None
layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
placed = []
for cy, cx in spots:
    t = min(max((cx + 40) / (W + 80), 0), 0.999)
    centre = t * n
    cands = sorted(range(n), key=lambda i: abs(i + 0.5 - centre) + random.random() * 2.2)
    pick = next((pool[i] for i in cands[:5] if pool[i]["kind"] != last_kind), pool[cands[0]])
    last_kind = pick["kind"]
    im = pick["im"]
    x = cx - im.width // 2
    y = cy + TH // 4 - im.height
    sd.ellipse((cx - 30 * S // 2 * 1, cy - 8 * S // 2 * 1 + 4, cx + 30 * S // 2, cy + 8 * S // 2 + 4), fill=(80, 60, 30, 55))
    placed.append((y + im.height, x, y, im))
placed.sort(key=lambda p: p[0])
for _, x, y, im in placed:
    layer.alpha_composite(im, (x, y)) if x >= 0 and y >= 0 and x + im.width <= W and y + im.height <= H else layer.paste(im, (x, y), im)
img = Image.alpha_composite(img, shadow)
img = Image.alpha_composite(img, layer)

# ---- the band ----
d = ImageDraw.Draw(img)
band_top, band_bot = 186, 412
amber, dark, cream = (214, 185, 141, 255), (26, 17, 10, 255), (240, 230, 210, 255)
d.rectangle((0, band_top - 8, W, band_bot + 8), fill=amber)
d.rectangle((0, band_top - 4, W, band_bot + 4), fill=dark)
d.rectangle((0, band_top - 4, W, band_top - 3), fill=(60, 42, 26, 255))
title_font = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 132)
sub_font = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 46)

def centred(text, font, y, fill):
    l, t, r, b = d.textbbox((0, 0), text, font=font)
    d.text(((W - (r - l)) // 2 - l, y - t), text, font=font, fill=fill)

centred("EC SHOP", title_font, band_top + 26, amber)
centred("Every furni. Every product code.", sub_font, band_top + 26 + 96 + 40, cream)

img.convert("RGB").save(OUT, optimize=True)
print("wrote", OUT, img.size, "pool", n)
