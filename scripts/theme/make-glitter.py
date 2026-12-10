"""Generates the glitter textures in public/theme/ (seamless tiles).
glitter.png: flakes on deep hot pink. sparkles.png: bright star glints on transparent, layered on top to twinkle.
Run: python3 scripts/theme/make-glitter.py  (needs Pillow + numpy). Deterministic: same output every run."""
import numpy as np
from PIL import Image, ImageFilter

S = 256
rng = np.random.default_rng(20261210)
out = "public/theme/"

def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=float)

base = hexrgb("#b3005f")
img = np.tile(base, (S, S, 1))
# Fine grain so the base isn't flat
img += rng.normal(0, 6, (S, S, 1)) * np.array([1.0, 0.4, 0.7])

# Flakes: mostly pinks, some gold, lilac and white. Kept small and mid-bright so white text stays readable.
palette = [("#ff5fae", 0.34), ("#ff8fc8", 0.22), ("#ffc2e0", 0.10), ("#e0218a", 0.14), ("#ffd23f", 0.08), ("#c9a6ff", 0.06), ("#ffffff", 0.06)]
cols = np.array([hexrgb(c) for c, _ in palette]); probs = np.array([p for _, p in palette]); probs /= probs.sum()
n = 2600
xs, ys = rng.integers(0, S, n), rng.integers(0, S, n)
ci = rng.choice(len(cols), n, p=probs)
alpha = rng.uniform(0.25, 0.75, n)
size = rng.choice([1, 1, 1, 2, 2, 3], n)
for x, y, c, a, s in zip(xs, ys, ci, alpha, size):
    for dx in range(s):
        for dy in range(s):
            px, py = (x + dx) % S, (y + dy) % S  # wrap: seamless tile
            facet = rng.uniform(0.7, 1.15)        # each facet catches light differently
            img[py, px] = img[py, px] * (1 - a) + np.clip(cols[c] * facet, 0, 255) * a
img = np.clip(img, 0, 255).astype(np.uint8)
Image.fromarray(img, "RGB").save(out + "glitter.png", optimize=True)

# Sparkle glints: soft 4-point stars on transparent
sp = np.zeros((S, S, 4), dtype=float)
for _ in range(26):
    x, y = rng.integers(0, S, 2); r = rng.integers(2, 6); a = rng.uniform(0.55, 0.95)
    tint = hexrgb(rng.choice(["#ffffff", "#fff3b0", "#ffe0f0"]))
    for d in range(-r, r + 1):
        f = (1 - abs(d) / (r + 1)) ** 1.6 * a
        for px, py in (((x + d) % S, y), (x, (y + d) % S)):
            sp[py, px, :3] = tint; sp[py, px, 3] = max(sp[py, px, 3], f * 255)
    sp[y, x, 3] = 255; sp[y, x, :3] = 255
glow = Image.fromarray(np.clip(sp, 0, 255).astype(np.uint8), "RGBA").filter(ImageFilter.GaussianBlur(0.6))
crisp = Image.fromarray(np.clip(sp, 0, 255).astype(np.uint8), "RGBA")
Image.alpha_composite(glow, crisp).save(out + "sparkles.png", optimize=True)
print("ok")
