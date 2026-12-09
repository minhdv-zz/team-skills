"""Check that each UV piece (true UV island) carries ONE consistent texture on the final baseColor.
  uv run --with pillow --with numpy --with scipy python uv_piece_check.py <baseColor.png> <labels_dir> <out_sheet.png>
labels_dir = output of uv_piece_labels.py. For every piece: 2-means in RGB; flagged when both clusters hold >= MINFRAC of the
pixels, their centres differ by >= DIST (70) levels and the minority cluster is a few solid regions (<= 3 big components):
that is two textures in one piece (orange next to brown). Grain, grooves and shading differ by < 70 or are thin/scattered and pass.
Prints a table, writes a contact sheet of flagged pieces (crop, id, classes, centres). Exit code = number flagged."""
import sys, json, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
bc, ld, sheet = sys.argv[1:4]
MINFRAC, DIST = 0.10, 70.0
img = np.array(Image.open(bc).convert('RGB')).astype(np.float32)
lab = np.array(Image.open(ld + '/piece_labels.png').convert('RGB')).astype(int); ids = lab[..., 0] + 256 * lab[..., 1]
info = json.load(open(ld + '/pieces.json')); flagged = []
for pid_s, meta in info.items():
    pid = int(pid_s); m = ids == pid
    if m.sum() < 400: continue
    ys, xs = np.where(m); px = img[m]
    c = np.stack([px.min(0), px.max(0)])                       # init: darkest/brightest
    for _ in range(12):
        d = ((px[:, None, :] - c[None]) ** 2).sum(2); a = d.argmin(1)
        for k in (0, 1):
            if (a == k).any(): c[k] = px[a == k].mean(0)
    n1 = (a == 1).sum(); fr = min(n1, len(a) - n1) / len(a); dist = float(np.linalg.norm(c[0] - c[1]))
    if fr < MINFRAC or dist < DIST: continue
    mino = 1 if n1 < len(a) - n1 else 0
    mm = np.zeros(m.shape, bool); mm[ys[a == mino], xs[a == mino]] = True
    cl, ncomp = ndi.label(mm); sz = ndi.sum(mm, cl, range(1, ncomp + 1)); big = int((sz > 0.15 * mm.sum()).sum())
    yy, xx = np.where(mm); fill = mm.sum() / float((yy.max() - yy.min() + 1) * (xx.max() - xx.min() + 1))
    if big <= 3:     # a few solid regions, not scattered grain; fill ratio is printed for info only
        flagged.append((pid, meta, fr, dist, c.copy(), fill))
print('pieces checked', len(info), 'flagged', len(flagged))
for pid, meta, fr, dist, c, fill in flagged:
    print('FLAG piece', pid, 'classes', meta['classes'], 'bbox', [round(v) for v in meta['bbox']], 'minor %.0f%%' % (fr * 100), 'fill %.2f' % fill, 'dist %.0f' % dist, 'centres', c.round().astype(int).tolist())
if flagged:
    T = 260; cols = min(4, len(flagged)); rows = (len(flagged) + cols - 1) // cols
    S = Image.new('RGB', (cols * T, rows * (T + 28)), (30, 33, 40)); dr = ImageDraw.Draw(S)
    for i, (pid, meta, fr, dist, c, fill) in enumerate(flagged):
        x0, y0, x1, y1 = [int(v) for v in meta['bbox']]; p = 8
        crop = Image.fromarray(img[max(y0 - p, 0):y1 + p, max(x0 - p, 0):x1 + p].astype(np.uint8)); crop.thumbnail((T, T))
        ox, oy = (i % cols) * T, (i // cols) * (T + 28); S.paste(crop, (ox, oy + 28))
        dr.text((ox + 4, oy + 4), 'piece %d %s' % (pid, ','.join(meta['classes'])), fill=(255, 255, 255))
    S.save(sheet); print('sheet', sheet)
sys.exit(len(flagged))
