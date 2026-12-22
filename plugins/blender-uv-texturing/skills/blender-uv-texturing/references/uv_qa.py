"""UV QA helpers (reference section 18). Read-only, Object Mode, numpy only. Tested in Blender 5.3 on a 2-object atlas.

    exec(open('<skill>/references/uv_qa.py').read())
Functions: uvs, tris_of, face_metrics (anisotropy / density px per m / area / UV signed area per face), seam_islands,
uv_edge_islands (islands by shared UV EDGES, valid under stacking), uv_mismatch (non-seam edges whose UVs differ),
overlap_pairs_multi + classify_pairs (exact stacks vs partial overlap), raster / min_gap (padding in px),
gravity_check (share of steep-face area whose +v points up), edge_alignment.
Island labels from mesh connectivity (seam_islands) are WRONG for the padding test when parts are stacked or when a
seam island is UV-disconnected: use uv_edge_islands labels on the representative faces.
"""
import bpy, bmesh, math, collections
import numpy as np

RES = 2048


def uvs(me):
    u = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', u); return u.reshape(-1, 2)


def tris_of(o):
    me = o.data; me.calc_loop_triangles(); U = uvs(me); Q, fid = [], []
    for t in me.loop_triangles:
        Q.append(U[list(t.loops)]); fid.append(t.polygon_index)
    return np.array(Q), np.array(fid)


def overlap_pairs_multi(objs, eps=2e-5, grid=256):
    Q, fid, oid = [], [], []
    for k, o in enumerate(objs):
        q, f = tris_of(o); Q.append(q); fid.append(f); oid.append(np.full(len(f), k))
    Q = np.concatenate(Q); fid = np.concatenate(fid); oid = np.concatenate(oid)
    lo, hi = Q.min(1), Q.max(1); cells = collections.defaultdict(list)
    for i in range(len(Q)):
        for gx in range(int(math.floor(lo[i, 0] * grid)), int(math.floor(hi[i, 0] * grid)) + 1):
            for gy in range(int(math.floor(lo[i, 1] * grid)), int(math.floor(hi[i, 1] * grid)) + 1):
                cells[(gx, gy)].append(i)
    def sat(a, b):
        for t in (a, b):
            for i in range(3):
                d = t[(i + 1) % 3] - t[i]; ax = np.array([-d[1], d[0]]); n = np.hypot(*ax)
                if n < 1e-12: continue
                ax /= n; pa, pb = a @ ax, b @ ax
                if pa.max() <= pb.min() + eps or pb.max() <= pa.min() + eps: return False
        return True
    seen = set(); out = []
    for ids in cells.values():
        for x in range(len(ids)):
            for y in range(x + 1, len(ids)):
                i, j = ids[x], ids[y]
                if (oid[i] == oid[j] and fid[i] == fid[j]) or (i, j) in seen: continue
                seen.add((i, j))
                if (hi[i] <= lo[j]).any() or (hi[j] <= lo[i]).any() or not sat(Q[i], Q[j]): continue
                out.append((int(oid[i]), int(fid[i]), int(oid[j]), int(fid[j])))
    return out


def classify_pairs(objs, pairs, tol=3e-5):
    """split overlap pairs into exact stacks (same UV polygon, any corner order) and partial overlaps (defects)"""
    U = [uvs(o.data) for o in objs]
    def poly(oi, f):
        p = objs[oi].data.polygons[f]; q = U[oi][p.loop_start:p.loop_start + p.loop_total]
        return q[np.lexsort((q[:, 1].round(5), q[:, 0].round(5)))]
    exact, partial = set(), []
    for oi, f1, oj, f2 in pairs:
        a, b = poly(oi, f1), poly(oj, f2)
        if a.shape == b.shape and np.abs(a - b).max() < tol: exact.add((oi, f1)); exact.add((oj, f2))
        else: partial.append((oi, f1, oj, f2))
    return exact, partial


def seam_islands(o):
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    par = list(range(len(bm.faces)))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for e in bm.edges:
        if not e.seam and len(e.link_faces) == 2: par[find(e.link_faces[0].index)] = find(e.link_faces[1].index)
    ids = np.array([find(i) for i in range(len(bm.faces))]); bm.free(); return ids


def uv_edge_islands(o, keep=None):
    """{face: island id}: faces joined when they share an identical UV edge. keep = optional set of faces (representatives)."""
    me = o.data; U = uvs(me); par = {}
    def find(a):
        par.setdefault(a, a)
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    ed = collections.defaultdict(list)
    for p in me.polygons:
        if keep is not None and p.index not in keep: continue
        k = p.loop_total
        for i in range(k):
            a = tuple(U[p.loop_start + i].round(5)); b = tuple(U[p.loop_start + (i + 1) % k].round(5))
            ed[(min(a, b), max(a, b))].append(p.index)
    for lst in ed.values():
        for f in lst[1:]: par[find(f)] = find(lst[0])
    for p in me.polygons:
        if keep is None or p.index in keep: find(p.index)
    return {f: find(f) for f in par}


def uv_mismatch(o, tol=1e-6):
    """(count, max) of non-seam manifold edges whose two faces disagree on the UV of the edge ends. Must be 0 before packing."""
    me = o.data; U = uvs(me); em = collections.defaultdict(list)
    for p in me.polygons:
        k = p.loop_total
        for i in range(k):
            la, lb = p.loop_start + i, p.loop_start + (i + 1) % k; a, b = me.loops[la].vertex_index, me.loops[lb].vertex_index
            em[(min(a, b), max(a, b))].append((la, lb, a))
    seam = {(min(e.vertices), max(e.vertices)) for e in me.edges if e.use_seam}; bad = 0; mx = 0.0
    for key, lst in em.items():
        if len(lst) != 2 or key in seam: continue
        (a1, b1, v1), (a2, b2, v2) = lst
        ua1, ub1 = (U[a1], U[b1]) if v1 == key[0] else (U[b1], U[a1]); ua2, ub2 = (U[a2], U[b2]) if v2 == key[0] else (U[b2], U[a2])
        d = max(np.abs(ua1 - ua2).max(), np.abs(ub1 - ub2).max()); mx = max(mx, float(d)); bad += d >= tol
    return int(bad), mx


def face_metrics(o, res=RES):
    """per face: (max anisotropy, density px/m, 3D area m2, UV signed area)"""
    me = o.data; M = o.matrix_world; me.calc_loop_triangles()
    co = np.array([(M @ v.co)[:] for v in me.vertices]); U = uvs(me)
    lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); per = collections.defaultdict(list)
    for t in me.loop_triangles:
        ls = list(t.loops); vs = co[lv[ls]]; e1, e2 = vs[1] - vs[0], vs[2] - vs[0]; l1 = np.linalg.norm(e1)
        if l1 < 1e-12: continue
        x = e1 / l1; y = e2 - x * (e2 @ x); ly = np.linalg.norm(y)
        if ly < 1e-12: continue
        B = np.array([[l1, e2 @ x], [0, ly]]); D = np.array([U[ls[1]] - U[ls[0]], U[ls[2]] - U[ls[0]]])
        s = np.linalg.svd(np.linalg.solve(B.T, D).T, compute_uv=False)
        if s[1] > 1e-12: per[t.polygon_index].append((s[0] / s[1], math.sqrt(s[0] * s[1]) * res, 0.5 * l1 * ly))
    out = np.zeros((len(me.polygons), 4))
    for p in me.polygons:
        v = per.get(p.index)
        if not v: continue
        a = np.array([z[2] for z in v]); q = U[p.loop_start:p.loop_start + p.loop_total]
        sa = 0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])
        out[p.index] = (max(z[0] for z in v), np.average([z[1] for z in v], weights=a), a.sum(), sa)
    return out


def raster_labels(objs, labels, n=2048):
    """label image from per-object {face: island id}; faces missing from the dict are not drawn (pass representatives only)."""
    lab = np.zeros((n, n), np.int32); gid = 0
    for o, lm in zip(objs, labels):
        ids = {r: i + 1 for i, r in enumerate(sorted(set(lm.values())))}; q, f = tris_of(o)
        for tri, fi in zip(q, f):
            if fi not in lm: continue
            g = gid + ids[lm[fi]]; p = tri * n
            x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int)
            x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, n - 1); y1 = min(y1, n - 1)
            if x1 < x0 or y1 < y0: continue
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); a, b, c = p
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-12: continue
            l1 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
            l2 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
            m = (l1 >= 0) & (l2 >= 0) & (1 - l1 - l2 >= 0); lab[y0:y1 + 1, x0:x1 + 1][m] = g
        gid += len(ids) + 1
    return lab


def min_gap(lab, maxg=30):
    """smallest distance in px between two different labels (returns maxg+1 when none closer); self-test: gap of 8 empty px returns 9"""
    for g in range(1, maxg + 1):
        for dx in range(0, g + 1):
            dy = int(round(math.sqrt(max(g * g - dx * dx, 0))))
            for sx, sy in ((dx, dy), (dx, -dy)):
                if sx == 0 and sy == 0: continue
                a = lab[max(0, -sy):lab.shape[0] - max(0, sy), max(0, -sx):lab.shape[1] - max(0, sx)]
                b = lab[max(0, sy):, max(0, sx):][:a.shape[0], :a.shape[1]]
                if ((a != 0) & (b != 0) & (a != b)).any(): return g
    return maxg + 1


def gravity_check(o, thr=0.7):
    """steep faces (|nz| < thr): area share whose +v direction has dot with world-up (projected into the face) > 0.9 and > 0.
    A 45-degree diagonal brace cannot exceed 0.71 when its island is axis-aligned, so read both numbers."""
    me = o.data; M = o.matrix_world; U = uvs(me)
    co = np.array([(M @ v.co)[:] for v in me.vertices]); tot = good = pos = 0.0
    for p in me.polygons:
        n = np.array((M.to_3x3() @ p.normal)[:]); n /= np.linalg.norm(n)
        if abs(n[2]) >= thr: continue
        vs = [me.loops[l].vertex_index for l in p.loop_indices]; L = list(p.loop_indices)
        e1, e2 = co[vs[1]] - co[vs[0]], co[vs[2]] - co[vs[0]]; Mx = np.array([U[L[1]] - U[L[0]], U[L[2]] - U[L[0]]]).T
        if abs(np.linalg.det(Mx)) < 1e-14: continue
        ab = np.linalg.solve(Mx, np.array([0, 1.0])); v3 = ab[0] * e1 + ab[1] * e2; v3 /= np.linalg.norm(v3)
        up = np.array([0, 0, 1.0]) - n * n[2]; up /= np.linalg.norm(up); d = float(v3 @ up)
        tot += p.area; good += p.area * (d > 0.9); pos += p.area * (d > 0)
    return dict(area=round(tot, 2), share_up_0p9=round(good / tot, 4), share_pos=round(pos / tot, 4))
