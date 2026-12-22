"""Per-island / per-face tone map for a split FBX. Run headless:
  <blender> -b --python tone_map.py -- <split.fbx> <out_dir>
Writes <out_dir>/tone_<material>.png (2048, neutral 128 grey, Non-Color). Each connected UV island gets a random
value shift + warm/cool tilt (R up / B down); faces whose UV area >= threshold get an extra jitter (planks, slates).
Seed = part name + island UV bbox, so duplicated islands (two towers) get the same tone. Load in TextureCraft as a UV
image layer, Overlay 0.7 for wood/roof/steel, Overlay 0.3 for stone (Soft light is too weak; hue tilt at 100% is garish).
Edit CLS: key = part name without _001/_002, value = (island sigma, face sigma, hue sigma, face-area threshold)."""
import bpy, bmesh, sys, zlib, random
import numpy as np
fbx, outdir = sys.argv[sys.argv.index('--') + 1:][:2]
CLS = {'Tower_Stone': (30, 5, 14, 1e9), 'Tower_Wood': (24, 9, 10, 3e-4), 'Tower_Roof': (18, 16, 10, 1.5e-4),
       'Tower_Iron': (16, 6, 6, 1e9), 'Gate_Wood': (22, 34, 10, 2e-4), 'Gate_Beam': (22, 10, 10, 3e-4),
       'Gate_Iron': (20, 10, 8, 2e-4)}
N = 2048
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
img = {}
def fill(a, uv, col):
    xs = [p[0] * N for p in uv]; ys = [(1 - p[1]) * N for p in uv]
    x0 = max(int(min(xs)), 0); x1 = min(int(max(xs)) + 1, N - 1); y0 = max(int(min(ys)), 0); y1 = min(int(max(ys)) + 1, N - 1)
    if x1 < x0 or y1 < y0: return
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    (ax, ay), (bx, by), (cx, cy) = zip(xs, ys)
    d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: return
    w1 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d; w2 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d; w3 = 1 - w1 - w2
    m = (w1 >= -0.02) & (w2 >= -0.02) & (w3 >= -0.02)
    a[y0:y1 + 1, x0:x1 + 1][m] = col
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    key = o.name.replace('_001', '').replace('_002', '')
    if key not in CLS: continue
    sI, sF, sH, thr = CLS[key]; mat = o.data.materials[0].name
    a = img.setdefault(mat, np.full((N, N, 3), 128.0, np.float32))
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); uvl = bm.loops.layers.uv.active; seen = set()
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; fs = [f]; seen.add(f.index)
        while st:
            c = st.pop()
            for e in c.edges:
                for l in e.link_faces:
                    if l.index not in seen: seen.add(l.index); st.append(l); fs.append(l)
        us = [l[uvl].uv for ff in fs for l in ff.loops]
        rk = zlib.crc32(('%s%.3f%.3f%.3f' % (key, min(u.x for u in us), min(u.y for u in us), max(u.x for u in us))).encode())
        r = random.Random(rk); dv = r.gauss(0, sI); dh = r.gauss(0, sH)
        for ff in fs:
            uv = [l[uvl].uv for l in ff.loops]
            area = 0.5 * abs(sum(uv[i].x * uv[(i + 1) % len(uv)].y - uv[(i + 1) % len(uv)].x * uv[i].y for i in range(len(uv))))
            fr = random.Random(zlib.crc32(('%d%s%d' % (rk, key, ff.index)).encode()))
            v = dv + (fr.gauss(0, sF) if area >= thr else 0); h = dh + (fr.gauss(0, sH * 0.5) if area >= thr else 0)
            v = max(-70, min(70, v)); col = (128 + v + h, 128 + v, 128 + v - h)
            for i in range(1, len(uv) - 1): fill(a, [uv[0], uv[i], uv[i + 1]], col)
for mat, a in img.items():
    im = bpy.data.images.new(mat, N, N, alpha=False); im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((N, N, 4), np.float32); rgba[:, :, :3] = (np.clip(a, 0, 255) / 255.0)[::-1]
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = '%s/tone_%s.png' % (outdir, mat); im.file_format = 'PNG'; im.save(); print('saved', mat)
