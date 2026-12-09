import bpy, sys, json
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
fbx, out = a[:2]; N = 2048
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx)
pos = np.zeros((N, N, 3), np.float32); nrm = np.zeros((N, N, 3), np.float32); pid = np.full((N, N), -1, np.int8); fid=np.full((N,N),-1,np.int32)
names=[]; fcount=0
for pi,o in enumerate([o for o in bpy.data.objects if o.type=='MESH']):
    names.append(o.name); me = o.data; uv = me.uv_layers.active.data; mw = o.matrix_world; mn=mw.to_3x3()
    for poly in me.polygons:
        fcount+=1
        nv=mn@poly.normal; idx = poly.loop_indices; P = [mw @ me.vertices[me.loops[i].vertex_index].co for i in idx]; U = [(uv[i].uv.x * N, (1 - uv[i].uv.y) * N) for i in idx]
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
                sub = nrm[y0:y1 + 1, x0:x1 + 1, c]; sub[m] = nv[c]
            pid[y0:y1+1,x0:x1+1][m]=pi; fid[y0:y1+1,x0:x1+1][m]=fcount
np.savez_compressed(out, pos=pos, nrm=nrm, pid=pid, fid=fid, names=np.array(names)); print('POSMAP', names, int((pid>=0).sum()))
