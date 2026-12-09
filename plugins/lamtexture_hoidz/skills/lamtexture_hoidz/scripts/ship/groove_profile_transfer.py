"""Make the grooves of one UV piece look like the grooves of another (width, depth, lit lip), without moving them.
  uv run --with pillow --with numpy --with scipy python groove_profile_transfer.py <atlas.png> <labels.png> <out.png> <src_piece> <src_dir x|y> <dst_piece> <dst_rows_csv> [flip 0|1]
src_dir x = the source grooves run along the piece's y (vertical grooves: cross-section is taken along x); dst rows = approximate atlas rows of the target's horizontal grooves
(refined to the darkest row). The median cross-section of ~90 source grooves (ratio to the local board colour, offsets -14..14) is stamped over each target groove, per column,
on top of the local board colour. flip=1 puts the lit lip on the smaller-row side (Ship201 stern: larger atlas row = higher on the ship, lip below the groove)."""
import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
atl, labp, outp, sp, sdir, dp, rows_s = sys.argv[1:8]; flip = len(sys.argv) > 8 and sys.argv[8] == '1'; sp, dp = int(sp), int(dp)
A = np.array(Image.open(atl).convert('RGB')).astype(np.float32); L = A.mean(2)
lab = np.array(Image.open(labp).convert('RGB')).astype(int); pid = lab[..., 0] + 256 * lab[..., 1]; ms = pid == sp; md = pid == dp
profs = []
for q in range(60, 2000, 40):                                              # sample lines across the source piece
    idx = np.where(ms[q] if sdir == 'x' else ms[:, q])[0]
    if len(idx) < 60: continue
    line = L[q, idx] if sdir == 'x' else L[idx, q]; sm = ndi.uniform_filter1d(line, 3); r = sm - ndi.median_filter(sm, size=41)
    for i in range(14, len(r) - 14):
        if r[i] < -12 and r[i] <= r[i - 1] and r[i] <= r[i + 1] and (np.diff(idx[i - 14:i + 15]) == 1).all():
            profs.append(A[q, idx[i - 14:i + 15]] if sdir == 'x' else A[idx[i - 14:i + 15], q])
P = np.array(profs); base = np.median(np.concatenate([P[:, :4], P[:, -4:]], 1), axis=1); prof = np.median(P / base[:, None, :], axis=0)
print('source grooves', len(P), 'depth', prof.mean(1).min().round(2)); prof = prof[::-1] if flip else prof
res = A.copy(); rows = []
for g0 in [int(v) for v in rows_s.split(',')]:
    cols = np.where(md[g0])[0]; c0, c1 = cols.min() + 10, cols.max() - 10; rows.append(g0 - 8 + int(L[g0 - 8:g0 + 9, c0:c1].mean(1).argmin()))
for g in rows:
    for x in np.where(md[g])[0]:
        if not md[g - 14:g + 15, x].all(): continue
        b = (A[g - 14:g - 8, x].mean(0) + A[g + 9:g + 15, x].mean(0)) / 2
        for o in range(-14, 15): res[g + o, x] = b * prof[o + 14]
Image.fromarray(np.clip(res, 0, 255).astype(np.uint8)).save(outp); print('grooves rewritten at rows', rows)
