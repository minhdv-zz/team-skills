"""Rebuild a tiled brick PNG with per-brick tone variation and dark mortar (pure PIL, run with python3 -I).
  python3 -I brick_tile.py <in_tile.png> <out_tile.png> [sigma=0.21] [mortar=0.14] [outliers=6]
Mortar = pixels with luminance < 82 (darkened to `mortar` x); every connected brick gets value x gauss(1, sigma)
clamped 0.62..1.4 and an R/B hue tilt; `outliers` random bricks forced to 0.62 or 1.4. Seed fixed (11) so reruns match.
Verified on a 1056 px tile with 55 bricks (about 10 s)."""
import sys, random
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
sigma = float(sys.argv[3]) if len(sys.argv) > 3 else 0.21
mortar = float(sys.argv[4]) if len(sys.argv) > 4 else 0.14
outl = int(sys.argv[5]) if len(sys.argv) > 5 else 6
im = Image.open(src).convert('RGB'); W, H = im.size; px = im.load()
lum = lambda c: 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
lab = [[0] * W for _ in range(H)]; n = 0
for y in range(H):
    for x in range(W):
        if lab[y][x] or lum(px[x, y]) < 82: continue
        n += 1; st = [(x, y)]; lab[y][x] = n
        while st:
            cx, cy = st.pop()
            for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                if 0 <= nx < W and 0 <= ny < H and not lab[ny][nx] and lum(px[nx, ny]) >= 82:
                    lab[ny][nx] = n; st.append((nx, ny))
rnd = random.Random(11)
par = {i: (min(1.4, max(0.62, rnd.gauss(1, sigma))), rnd.gauss(0, sigma * 0.5)) for i in range(1, n + 1)}
for i in rnd.sample(range(1, n + 1), min(outl, n)): par[i] = (rnd.choice((0.62, 1.4)), par[i][1])
out = Image.new('RGB', (W, H)); po = out.load()
for y in range(H):
    for x in range(W):
        r, g, b = px[x, y]; l = lab[y][x]
        if l == 0: po[x, y] = (int(r * mortar), int(g * mortar * 0.86), int(b * mortar * 0.86)); continue
        v, h = par[l]; po[x, y] = (min(255, int(r * v * (1 + h))), min(255, int(g * v)), min(255, int(b * v * (1 - h))))
out.save(dst); print('bricks', n)
