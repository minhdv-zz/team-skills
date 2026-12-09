"""Median-ish colour per UV piece on the EXPORTED baseColor (texturecraft-cli export), for pieces whose mean falls in an RGB box. Writes json {piece: [r,g,b]}.
  uv run --with pillow --with numpy --with scipy python piece_means_measure.py <baseColor.png> <piece_labels.png> <out.json> [rmin rmax gmin gmax bmin bmax minpx]
Default box = the orange trim family (R>=205, 90<=G<=135, B<=35, R-B>=170). Use find_objects slices: a naive per-piece full-image mask takes minutes."""
import numpy as np, sys, json
from PIL import Image
from scipy import ndimage as ndi
exp, labp, outp = sys.argv[1:4]; box = [float(v) for v in sys.argv[4:11]] if len(sys.argv) > 4 else [205, 255, 90, 135, 0, 35, 1500]
lab = np.array(Image.open(labp).convert('RGB')).astype(int); pid = lab[..., 0] + 256 * lab[..., 1]
E = np.array(Image.open(exp).convert('RGB')).astype(np.float32); sl = ndi.find_objects(pid); out = {}
for i in np.unique(pid):
    if i == 0 or sl[i - 1] is None: continue
    s = sl[i - 1]; m = pid[s] == i
    if m.sum() < box[6]: continue
    mean = E[s][m].mean(0)
    if box[0] <= mean[0] <= box[1] and box[2] <= mean[1] <= box[3] and box[4] <= mean[2] <= box[5]: out[int(i)] = [round(float(v), 1) for v in mean]
json.dump(out, open(outp, 'w')); arr = np.array(list(out.values())); print(len(out), 'pieces; mean', arr.mean(0).round(1), 'std', arr.std(0).round(1), 'min', arr.min(0), 'max', arr.max(0))
