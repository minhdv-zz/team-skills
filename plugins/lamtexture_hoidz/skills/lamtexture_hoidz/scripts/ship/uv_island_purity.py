"""One UV island = one material = one texture. Find islands of a class whose atlas pixels contain another class's colour
(photo-projected atlases paint the neighbouring trim colour into hull/deck islands) and clean them.
  uv run --with pillow --with numpy --with scipy python uv_island_purity.py atlas.png uv_layout_classes.png out.png
uv_layout_classes.png = UV layout filled flat per class (headless Blender over the split FBX, one colour per part; see below).
Edit CLASSES (name -> layout colour) and FOREIGN (predicate on RGB marking the intruding colour; default = saturated orange).
Rules: foreign fraction < 0.5  -> island is wood-like: replace foreign pixels by the nearest clean pixel of the same island;
       0.6 .. 0.96            -> island is trim-like: replace the clean pixels by the nearest foreign (orange) pixel;
       ~0 or ~1               -> already pure, untouched. Padding is dilated from the island's own pixels only."""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
atlas, layout, outp = sys.argv[1:4]
CLASSES = {'hull': (40, 90, 220), 'panel': (0, 200, 220), 'deck': (40, 190, 70)}     # classes that must be pure wood
base = np.array(Image.open(atlas).convert('RGB')).astype(np.float32)
lay = np.array(Image.open(layout).convert('RGB')).astype(int)
R, G, B = base[..., 0], base[..., 1], base[..., 2]
FOREIGN = ndi.binary_dilation((R > 170) & (G > 80) & (B < 100) & (R - B > 110), iterations=3)
out = base.copy()
for name, col in CLASSES.items():
    m = np.abs(lay - np.array(col)).sum(2) < 12
    lab, n = ndi.label(m)
    for c in range(1, n + 1):
        isl = lab == c; px = int(isl.sum())
        if px < 300: continue
        fr = float((FOREIGN & isl).sum()) / px
        reg = ndi.binary_dilation(isl, iterations=8)
        print(name, 'island', c, 'px', px, 'foreign %.2f' % fr)
        if 0.6 < fr < 0.96:
            good = reg & FOREIGN; bad = reg & ~FOREIGN
        elif 0.003 < fr < 0.5:
            good = reg & ~FOREIGN; bad = reg & FOREIGN
        else: continue
        d, (iy, ix) = ndi.distance_transform_edt(~good, return_indices=True)
        out[bad] = base[iy, ix][bad]
Image.fromarray(out.astype(np.uint8)).save(outp)
