"""Pull the listed pieces to one target colour by shifting their pixels in the atlas(es) (only pieces that really carry pixels in that atlas: gray-128 placeholders are skipped,
so a piece that a layer's part mask hides is simply not changed there). Pads 16 px regenerated from each piece's own pixels.
  uv run --with pillow --with numpy --with scipy python piece_means_sync.py <means.json> <labels.png> <r,g,b target> <gain 0.9> <src1.png:dst1.png> [<src2.png:dst2.png> ...]
Loop: export baseColor -> piece_means_measure.py -> this -> swap images (use the NAME returned by resource.import) -> export again. Ship201: std R 5.3->0.8, G 7.3->2.2 in one round."""
import numpy as np, json, sys
from PIL import Image
from scipy import ndimage as ndi
meas = json.load(open(sys.argv[1])); labp = sys.argv[2]; T = np.array([float(v) for v in sys.argv[3].split(',')], np.float32); k = float(sys.argv[4])
lab = np.array(Image.open(labp).convert('RGB')).astype(int); pid = lab[..., 0] + 256 * lab[..., 1]; anyp = pid > 0; sl = ndi.find_objects(pid)
for pair in sys.argv[5:]:
    src, dst = pair.split(':'); A = np.array(Image.open(src).convert('RGB')).astype(np.float32); res = A.copy(); new = np.zeros(pid.shape, bool); n = 0
    for i, mean in meas.items():
        i = int(i); s = sl[i - 1]; m = pid[s] == i; px = A[s][m]
        if abs(px.mean() - 128) < 3 and px.std() < 2: continue
        r = res[s]; r[m] = np.clip(px + k * (T - np.array(mean, np.float32)), 0, 255); new[s] |= m; n += 1
    d, (iy, ix) = ndi.distance_transform_edt(~new, return_indices=True); pad = (d > 0) & (d <= 16) & (~anyp); res[pad] = res[iy, ix][pad]
    Image.fromarray(np.clip(res, 0, 255).astype(np.uint8)).save(dst); print(src, '->', dst, 'pieces shifted', n)
