"""Label every true UV island (faces connected through shared UV edges, across ALL parts) with an id.
  blender -b --python uv_piece_labels.py -- <split.fbx> <out_dir> [N=2048]
Writes <out_dir>/piece_labels.png (RGB: id = R + 256*G, 0 = background) and <out_dir>/pieces.json
({id: {classes:{part:uvpx_area}, bbox:[x0,y0,x1,y1]}}, image coords, y down)."""
import bpy, bmesh, sys, json
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
fbx, out = a[0], a[1]; N = int(a[2]) if len(a) > 2 else 2048
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx)
faces = []
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    bm = bmesh.new(); bm.from_mesh(o.data); uvl = bm.loops.layers.uv.active
    for f in bm.faces:
        pts = [(round(l[uvl].uv.x * N, 1), round((1 - l[uvl].uv.y) * N, 1)) for l in f.loops]
        ar = 0.5 * abs(sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))))
        faces.append((o.name.replace('ship_', ''), ar, [frozenset((pts[i], pts[(i + 1) % len(pts)])) for i in range(len(pts))], pts))
par = list(range(len(faces)))
def find(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
em = {}
for i, f in enumerate(faces):
    for e in f[2]:
        if e in em: par[find(i)] = find(em[e])
        else: em[e] = i
roots = {}
for i in range(len(faces)): roots.setdefault(find(i), []).append(i)
img = np.zeros((N, N, 3), np.uint8); info = {}
def tri(pid, p0, p1, p2):
    xs = [p0[0], p1[0], p2[0]]; ys = [p0[1], p1[1], p2[1]]
    x0 = max(int(min(xs)), 0); x1 = min(int(max(xs)) + 1, N - 1); y0 = max(int(min(ys)), 0); y1 = min(int(max(ys)) + 1, N - 1)
    if x1 < x0 or y1 < y0: return
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
    d = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1])
    if abs(d) < 1e-9: return
    w1 = ((p1[1] - p2[1]) * (gx - p2[0]) + (p2[0] - p1[0]) * (gy - p2[1])) / d
    w2 = ((p2[1] - p0[1]) * (gx - p2[0]) + (p0[0] - p2[0]) * (gy - p2[1])) / d
    m = (w1 >= -.02) & (w2 >= -.02) & (1 - w1 - w2 >= -.02)
    sub = img[y0:y1 + 1, x0:x1 + 1]; sub[m] = (pid % 256, pid // 256, 0)
for pid, (r, ids) in enumerate(roots.items(), 1):
    ca = {}; xs = []; ys = []
    for i in ids:
        c, ar, _, pts = faces[i]; ca[c] = ca.get(c, 0) + ar
        for p in pts: xs.append(p[0]); ys.append(p[1])
        for k in range(1, len(pts) - 1): tri(pid, pts[0], pts[k], pts[k + 1])
    info[pid] = {'classes': {c: round(v) for c, v in ca.items()}, 'bbox': [min(xs), min(ys), max(xs), max(ys)]}
import os; os.makedirs(out, exist_ok=True)
try:
    from PIL import Image  # Blender's python usually has no PIL: fall back to a bpy image
    Image.fromarray(img).save(out + '/piece_labels.png')
except Exception:
    im = bpy.data.images.new('lab', N, N, alpha=False); im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((N, N, 4), np.float32); rgba[:, :, :3] = (img / 255.0)[::-1]
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = out + '/piece_labels.png'; im.file_format = 'PNG'; im.save()
json.dump(info, open(out + '/pieces.json', 'w')); print('pieces', len(info))
