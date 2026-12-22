"""Glow-depth image for emissive-looking glass / lamps (baseColor only). Two steps:
 1) <blender> -b --python glow_depth.py -- <split.fbx> /tmp/glow.json Tower_Glass Tower_Lamp
    (dumps per-face UVs + depth = 1-(dist from island centroid / island radius)^1.3 per vertex)
 2) python3 -I glow_depth.py --raster /tmp/glow.json /tmp/glow_depth.png [lamp_lift=1]
    (PIL raster: deep orange rim -> amber -> yellow -> hot core; background = (232,101,10)).
Use as a UV image layer, Normal 100%, masked to the glow parts, above their SD layer. Lamp islands are small and the
visible faces sit near the island rim, so Tower_Lamp depth is lifted (v*0.55+0.45) or the lantern reads dull brown."""
import sys, json
if '--raster' not in sys.argv:
    import bpy, bmesh
    a = sys.argv[sys.argv.index('--') + 1:]; fbx, out, parts = a[0], a[1], a[2:]
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx); res = []
    for name in parts:
        o = bpy.data.objects[name]; me = o.data; uv = me.uv_layers.active.data; M = o.matrix_world
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); seen = set()
        for f in bm.faces:
            if f.index in seen: continue
            st = [f]; seen.add(f.index); cur = []
            while st:
                c = st.pop(); cur.append(c.index)
                for e in c.edges:
                    for n in e.link_faces:
                        if n.index not in seen: seen.add(n.index); st.append(n)
            pts = [M @ me.vertices[v].co for fi in cur for v in me.polygons[fi].vertices]
            cen = sum(pts, pts[0] * 0) / len(pts); R = max((p - cen).length for p in pts) or 1
            for fi in cur:
                p = me.polygons[fi]
                res.append({'cls': name, 'uv': [(uv[i].uv[0], uv[i].uv[1]) for i in p.loop_indices],
                            'v': [max(0, 1 - (((M @ me.vertices[v].co) - cen).length / R) ** 1.3) for v in p.vertices]})
    json.dump(res, open(out, 'w')); print('FACES', len(res))
else:
    from PIL import Image
    i = sys.argv.index('--raster'); J = json.load(open(sys.argv[i + 1])); dst = sys.argv[i + 2]; N = 2048
    im = Image.new('RGB', (N, N), (232, 101, 10)); px = im.load()
    def ramp(t):
        t = max(0, min(1, t)); s = [(0, (176, 62, 4)), (0.4, (255, 150, 16)), (0.75, (255, 214, 80)), (1, (255, 246, 176))]
        for (a, ca), (b, cb) in zip(s, s[1:]):
            if t <= b:
                k = (t - a) / (b - a); return tuple(int(ca[j] + (cb[j] - ca[j]) * k) for j in range(3))
        return s[-1][1]
    def tri(P, V):
        xs = [p[0] for p in P]; ys = [p[1] for p in P]; a, b, c = P
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: return
        for y in range(max(0, int(min(ys)) - 1), min(N - 1, int(max(ys)) + 1) + 1):
            for x in range(max(0, int(min(xs)) - 1), min(N - 1, int(max(xs)) + 1) + 1):
                w0 = ((b[1] - c[1]) * (x + .5 - c[0]) + (c[0] - b[0]) * (y + .5 - c[1])) / den
                w1 = ((c[1] - a[1]) * (x + .5 - c[0]) + (a[0] - c[0]) * (y + .5 - c[1])) / den; w2 = 1 - w0 - w1
                if min(w0, w1, w2) >= -0.08: px[x, y] = ramp(w0 * V[0] + w1 * V[1] + w2 * V[2])
    for f in J:
        P = [(u * N, (1 - v) * N) for u, v in f['uv']]
        V = [min(1, x * 0.55 + 0.45) if f['cls'].endswith('Lamp') else x for x in f['v']]
        for k in range(1, len(P) - 1): tri((P[0], P[k], P[k + 1]), (V[0], V[k], V[k + 1]))
    im.save(dst); print('ok')
