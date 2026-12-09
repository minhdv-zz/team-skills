"""Compare region medians of a viewport screenshot with the same regions of the concept (concept check by NUMBERS).
  python3 -I region_compare.py <screenshot.png> <regions.json>
regions.json = {"model_bbox":[x0,x1,y0,y1]  (pixels of the model in the screenshot, front view),
 "regions":{"roof":{"shot_box":[fx0,fx1,fy0,fy1] (fractions of model_bbox) or "px":[x0,y0,x1,y1], "concept":[r,g,b]}, ...}}
Prints ours / concept / delta per region. Corrections used: new_base_sRGB = old_base + 0.8*delta (2-3 rounds were enough:
all regions within about 10 levels). Take the shot with camera.set yaw 90 pitch 0 + viewport.frame, Base color view.
Use large boxes on shaded regions (small boxes sit on highlights); tiled-image regions (brick) need a layer over the image,
the SimpleDiffuse base colour beneath hardly moves them."""
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); J = json.load(open(sys.argv[2]))
X0, X1, Y0, Y1 = J['model_bbox']
def med(b):
    px = list(im.crop(tuple(int(v) for v in b)).getdata()); return tuple(sorted(c[i] for c in px)[len(px) // 2] for i in range(3))
for k, r in J['regions'].items():
    if 'px' in r: b = r['px']
    else:
        f = r['shot_box']; b = (X0 + f[0] * (X1 - X0), Y0 + f[2] * (Y1 - Y0), X0 + f[1] * (X1 - X0), Y0 + f[3] * (Y1 - Y0))
    m = med(b); c = tuple(r['concept'])
    print('%-8s ours %-16s concept %-16s delta %s' % (k, m, c, tuple(c[i] - m[i] for i in range(3))))
