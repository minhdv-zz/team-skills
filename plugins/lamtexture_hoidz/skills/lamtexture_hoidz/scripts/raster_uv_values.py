"""python3 -I raster_uv_values.py in.json out.png [SIZE=2048] [GAIN=1] [R,G,B=255,175,60]
in.json from blender_light_spill.py ("faces": per-vertex values, interpolated) or blender_island_values.py ("islands": flat value mapped to grey 128+60*v).
Light spill -> black background, additive colour (use Screen). Island values -> mid-grey background (use Soft light)."""
import json, sys
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); out = sys.argv[2]
N = int(sys.argv[3]) if len(sys.argv) > 3 else 2048; gain = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
col = tuple(int(c) for c in sys.argv[5].split(",")) if len(sys.argv) > 5 else (255, 175, 60)
if "islands" in d:
    im = Image.new("L", (N, N), 128); dr = ImageDraw.Draw(im)
    for isl in d["islands"]:
        g = int(max(0, min(255, 128 + 60 * isl["v"])))
        for p in isl["polys"]:
            pts = [(u * N, (1 - v) * N) for u, v in p]; dr.polygon(pts, fill=g); dr.line(pts + [pts[0]], fill=g, width=3)
    im.convert("RGB").save(out); sys.exit()
img = Image.new("RGB", (N, N)); px = img.load()
def tri(a, b, c, va, vb, vc):
    xs = [a[0], b[0], c[0]]; ys = [a[1], b[1], c[1]]
    den = (b[1]-c[1])*(a[0]-c[0]) + (c[0]-b[0])*(a[1]-c[1])
    if abs(den) < 1e-9: return
    for y in range(max(0, int(min(ys))-1), min(N-1, int(max(ys))+1)+1):
        for x in range(max(0, int(min(xs))-1), min(N-1, int(max(xs))+1)+1):
            w0 = ((b[1]-c[1])*(x+.5-c[0]) + (c[0]-b[0])*(y+.5-c[1]))/den; w1 = ((c[1]-a[1])*(x+.5-c[0]) + (a[0]-c[0])*(y+.5-c[1]))/den; w2 = 1-w0-w1
            if min(w0, w1, w2) >= -0.05:
                v = max(0, min(1, (w0*va + w1*vb + w2*vc)*gain)); cur = px[x, y]
                px[x, y] = tuple(max(cur[i], int(col[i]*v)) for i in range(3))
for f in d["faces"]:
    P = [(u*N, (1-v)*N) for u, v in f["uv"]]
    for i in range(1, len(P)-1): tri(P[0], P[i], P[i+1], f["v"][0], f["v"][i], f["v"][i+1])
img.save(out)
