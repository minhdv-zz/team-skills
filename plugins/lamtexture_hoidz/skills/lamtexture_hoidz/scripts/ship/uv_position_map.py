"""Rasterise the WORLD position of every UV pixel of one part (object) into an npz, so textures can be laid out in real 3D distances
instead of UV distances (curved/tapered pieces are stretched in UV; tiles laid straight in UV look sheared on the model).
  blender -b --python uv_position_map.py -- <split.fbx> <part_name> <out.npz> [N=2048]
npz: pos (N,N,3) float32 world xyz, mask (N,N) bool. Then per row: across = cumulative |P(x+1)-P(x)| along x, along = P.y (or arc along y)."""
import bpy, sys
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
fbx, part, out = a[:3]; N = int(a[3]) if len(a) > 3 else 2048
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx)
o = bpy.data.objects[part]; me = o.data; uv = me.uv_layers.active.data; mw = o.matrix_world
pos = np.zeros((N, N, 3), np.float32); mask = np.zeros((N, N), bool)
for poly in me.polygons:
    idx = poly.loop_indices; P = [mw @ me.vertices[me.loops[i].vertex_index].co for i in idx]; U = [(uv[i].uv.x * N, (1 - uv[i].uv.y) * N) for i in idx]
    for k in range(1, len(idx) - 1):
        p0, p1, p2 = U[0], U[k], U[k + 1]; q0, q1, q2 = P[0], P[k], P[k + 1]
        x0 = max(int(min(p0[0], p1[0], p2[0])), 0); x1 = min(int(max(p0[0], p1[0], p2[0])) + 1, N - 1)
        y0 = max(int(min(p0[1], p1[1], p2[1])), 0); y1 = min(int(max(p0[1], p1[1], p2[1])) + 1, N - 1)
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        d = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1])
        if abs(d) < 1e-9: continue
        w0 = ((p1[1] - p2[1]) * (gx - p2[0]) + (p2[0] - p1[0]) * (gy - p2[1])) / d
        w1 = ((p2[1] - p0[1]) * (gx - p2[0]) + (p0[0] - p2[0]) * (gy - p2[1])) / d; w2 = 1 - w0 - w1
        m = (w0 >= -.01) & (w1 >= -.01) & (w2 >= -.01)
        for c in range(3):
            val = w0 * q0[c] + w1 * q1[c] + w2 * q2[c]
            sub = pos[y0:y1 + 1, x0:x1 + 1, c]; sub[m] = val[m]
        mask[y0:y1 + 1, x0:x1 + 1] |= m
np.savez_compressed(out, pos=pos, mask=mask); print('POSMAP', part, int(mask.sum()), 'px; y range', float(pos[mask][:, 1].min()), float(pos[mask][:, 1].max()))
