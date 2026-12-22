"""Spanning-tree isometric unfold for few islands (reference section 15, SKILL.md rule 19).

Use in Blender (Object Mode, one object per call). Usage via the MCP:
    exec(open('<skill>/references/tree_unfold_uv.py').read())
    info = unfold_with_cuts(obj)          # writes UV + seams on obj, returns dict
    q = quality(obj)                      # neg faces, overlap faces, anisotropy share, density spread
    # accept only if q['ov']==0 and quality is not worse than the old layout, else restore the saved UV/seams.

Each shell becomes one island (placed in a row inside the object, scaled so the largest UV
coordinate is `ext`); extra cuts are added only where the unfold overlaps. Repack and
`average_islands_scale` afterwards: this only fixes topology of the islands, not their scale.
Tested on a 0.01-scale hierarchy in Blender 5.3 (flat plank, 9 faces: 1 island; 77-face dome: 51 -> 21 islands).
"""
import bpy, math, heapq, random, collections
import numpy as np


def get_uv(me):
    u = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get('uv', u)
    return u.reshape(-1, 2)


def shell_count(me):
    par = list(range(len(me.vertices)))
    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]; a = par[a]
        return a
    for e in me.edges:
        par[find(e.vertices[0])] = find(e.vertices[1])
    return len({find(v) for p in me.polygons for v in p.vertices})


def uv_island_count(me, tol=1e-5):
    """Islands by UV connectivity (works when no seams are stored, e.g. hand-made UVs)."""
    uv = get_uv(me)
    par = list(range(len(me.polygons)))
    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]; a = par[a]
        return a
    em = collections.defaultdict(list)
    for p in me.polygons:
        k = p.loop_total
        for i in range(k):
            la, lb = p.loop_start + i, p.loop_start + (i + 1) % k
            a, b = me.loops[la].vertex_index, me.loops[lb].vertex_index
            em[(min(a, b), max(a, b))].append((p.index, la, lb, a))
    for key, lst in em.items():
        if len(lst) != 2:
            continue
        (f1, a1, b1, v1), (f2, a2, b2, v2) = lst
        ua1, ub1 = (uv[a1], uv[b1]) if v1 == key[0] else (uv[b1], uv[a1])
        ua2, ub2 = (uv[a2], uv[b2]) if v2 == key[0] else (uv[b2], uv[a2])
        if np.abs(ua1 - ua2).max() < tol and np.abs(ub1 - ub2).max() < tol:
            par[find(f1)] = find(f2)
    return len({find(i) for i in range(len(me.polygons))})


def unfold(o, mode='angle', seed=0, ext=0.3, forbid=frozenset(), info=None):
    """Write UVs/seams. mode 'angle' = cut the sharpest edges (max spanning tree on small dihedral);
    'rand' = random tree. `forbid` = edge keys (min,max vertex) that must not be crossed."""
    me, M = o.data, o.matrix_world
    co = np.array([(M @ v.co)[:] for v in me.vertices])
    rnd = random.Random(seed)
    polys = [(list(p.vertices), list(p.loop_indices)) for p in me.polygons]
    nf = len(polys); N = []; L = []; AR = []
    for vs, _ in polys:
        P = co[vs]; n = np.zeros(3)
        for i in range(len(vs)):
            n += np.cross(P[i], P[(i + 1) % len(vs)])
        a = np.linalg.norm(n); AR.append(a / 2)
        n = n / a if a > 1e-18 else np.array([0, 0, 1.0]); N.append(n)
        x = None
        for i in range(1, len(vs)):
            d = P[i] - P[0]
            if np.linalg.norm(d) > 1e-12:
                x = d / np.linalg.norm(d); break
        if x is None:
            x = np.array([1.0, 0, 0])
        y = np.cross(n, x)
        L.append(np.array([[(p - P[0]) @ x, (p - P[0]) @ y] for p in P]))
    em = collections.defaultdict(list)
    for fi, (vs, _) in enumerate(polys):
        for i in range(len(vs)):
            a, b = vs[i], vs[(i + 1) % len(vs)]
            em[(min(a, b), max(a, b))].append(fi)
    adj = collections.defaultdict(list)
    for key, lst in em.items():
        if len(lst) == 2 and key not in forbid:     # edges with 3+ faces are never crossed
            f1, f2 = lst
            ang = math.acos(max(-1, min(1, float(N[f1] @ N[f2]))))
            w = ang if mode == 'angle' else rnd.random()
            adj[f1].append((w, f2, key)); adj[f2].append((w, f1, key))
    P2 = [None] * nf; parent = [-1] * nf; tree = set(); comps = []
    for s in sorted(range(nf), key=lambda f: -AR[f]):
        if P2[s] is not None:
            continue
        comps.append([s]); P2[s] = L[s].copy(); h = []
        def push(f):
            for w, g, key in adj[f]:
                if P2[g] is None:
                    heapq.heappush(h, (w, rnd.random(), f, g, key))
        push(s)
        while h:
            w, _, pf, cf, key = heapq.heappop(h)
            if P2[cf] is not None:
                continue
            a, b = key; pv, cv = polys[pf][0], polys[cf][0]
            pa, pb = P2[pf][pv.index(a)], P2[pf][pv.index(b)]
            def attach(Lc):
                la, lb = Lc[cv.index(a)], Lc[cv.index(b)]
                v1, v2 = lb - la, pb - pa
                th = math.atan2(v2[1], v2[0]) - math.atan2(v1[1], v1[0])
                R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
                return (Lc - la) @ R.T + pa
            C = attach(L[cf]); ed = pb - pa
            side = lambda Z: ed[0] * (Z.mean(0) - pa)[1] - ed[1] * (Z.mean(0) - pa)[0]
            if side(P2[pf]) * side(C) > 0:           # neighbour with reversed winding: mirror it
                C = attach(L[cf] * np.array([1, -1]))
            P2[cf] = C; parent[cf] = pf; comps[-1].append(cf); tree.add(key); push(cf)
    uv = np.zeros((len(me.loops), 2)); x0 = 0.0
    for fl in comps:
        pts = np.vstack([P2[f] for f in fl]); mn = pts.min(0)
        for f in fl:
            Q = P2[f] - mn + np.array([x0, 0.0])
            for k, l in enumerate(polys[f][1]):
                uv[l] = Q[k]
        x0 += (pts.max(0) - mn)[0] * 1.05 + 1e-9
    uv *= ext / max(uv.max(), 1e-9)
    me.uv_layers.active.data.foreach_set('uv', uv.ravel())
    seam = np.zeros(len(me.edges), bool)
    for e in me.edges:
        k = (min(e.vertices), max(e.vertices))
        if k in em and len(em[k]) == 2 and k not in tree:
            seam[e.index] = True
    me.edges.foreach_set('use_seam', seam); me.update()
    if info is not None:
        info.update(parent=parent, N=N, polys=polys)
    return len(comps)


def overlap_pairs(o, eps=2e-5, grid=256):
    """Face pairs whose UV triangles overlap (Blender's own tessellation: never fan-triangulate n-gons)."""
    me = o.data; me.calc_loop_triangles(); uv = get_uv(me)
    Q = []; fid = []
    for t in me.loop_triangles:
        Q.append(uv[list(t.loops)]); fid.append(t.polygon_index)
    Q = np.array(Q); lo, hi = Q.min(1), Q.max(1); cells = collections.defaultdict(list)
    for i in range(len(Q)):
        for gx in range(int(math.floor(lo[i, 0] * grid)), int(math.floor(hi[i, 0] * grid)) + 1):
            for gy in range(int(math.floor(lo[i, 1] * grid)), int(math.floor(hi[i, 1] * grid)) + 1):
                cells[(gx, gy)].append(i)
    def sat(a, b):
        for t in (a, b):
            for i in range(3):
                d = t[(i + 1) % 3] - t[i]; ax = np.array([-d[1], d[0]]); nn = np.hypot(*ax)
                if nn < 1e-12:
                    continue
                ax /= nn; pa, pb = a @ ax, b @ ax
                if pa.max() <= pb.min() + eps or pb.max() <= pa.min() + eps:
                    return False
        return True
    seen = set(); out = []
    for ids in cells.values():
        for x in range(len(ids)):
            for y in range(x + 1, len(ids)):
                i, j = ids[x], ids[y]
                if fid[i] == fid[j] or (i, j) in seen:
                    continue
                seen.add((i, j))
                if (hi[i] <= lo[j]).any() or (hi[j] <= lo[i]).any() or not sat(Q[i], Q[j]):
                    continue
                out.append((fid[i], fid[j]))
    return out


def _tree_path(a, b, parent):
    pa = [a]
    while parent[pa[-1]] != -1: pa.append(parent[pa[-1]])
    pb = [b]
    while parent[pb[-1]] != -1: pb.append(parent[pb[-1]])
    lca = next((x for x in pb if x in set(pa)), None)
    if lca is None:
        return []
    ra, rb = pa[:pa.index(lca) + 1], pb[:pb.index(lca) + 1]
    return [(ra[i], ra[i + 1]) for i in range(len(ra) - 1)] + [(rb[i], rb[i + 1]) for i in range(len(rb) - 1)]


def unfold_with_cuts(o, max_cuts=25, random_tries=0, ext=0.3):
    """Angle tree first; on overlap cut the sharpest tree edge on the path between the first overlapping
    face pair and rebuild (max_cuts: about 25 normally, 150 for big non-developable shells).
    random_tries: random trees to try first (up to 40 helped on 60 of 217 objects)."""
    for s in range(1, random_tries + 1):
        unfold(o, 'rand', s, ext)
        if not overlap_pairs(o):
            return {'islands': uv_island_count(o.data), 'cuts': 0, 'tree': 'rand%d' % s, 'overlap': 0}
    forbid = set(); info = {}
    for it in range(max_cuts + 1):
        unfold(o, 'angle', 0, ext, frozenset(forbid), info)
        pr = overlap_pairs(o)
        if not pr or it == max_cuts:
            break
        N, polys = info['N'], info['polys']; best = None
        for f1, f2 in _tree_path(pr[0][0], pr[0][1], info['parent']):
            s_ = set(polys[f1][0]) & set(polys[f2][0])
            key = tuple(sorted(s_)) if len(s_) == 2 else None
            if key is None or key in forbid:
                continue
            w = math.acos(max(-1, min(1, float(N[f1] @ N[f2]))))
            if best is None or w > best[0]:
                best = (w, key)
        if best is None:
            break
        forbid.add(best[1])
    return {'islands': uv_island_count(o.data), 'cuts': len(forbid), 'tree': 'angle', 'overlap': len(overlap_pairs(o))}


def quality(o, res=2048):
    """Negative-area faces, overlapping face pairs, share of area with anisotropy > 1.5,
    per-face density CV and min/median ratio (world units; compare with the old layout, scale-free)."""
    me, M = o.data, o.matrix_world; me.calc_loop_triangles()
    co = np.array([(M @ v.co)[:] for v in me.vertices]); uv = get_uv(me)
    lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
    per = {}
    for t in me.loop_triangles:
        ls = list(t.loops); vs = co[lv[ls]]; e1, e2 = vs[1] - vs[0], vs[2] - vs[0]; l1 = np.linalg.norm(e1)
        if l1 < 1e-12: continue
        x = e1 / l1; y = e2 - x * (e2 @ x); ly = np.linalg.norm(y)
        if ly < 1e-12: continue
        B = np.array([[l1, e2 @ x], [0, ly]]); D = np.array([uv[ls[1]] - uv[ls[0]], uv[ls[2]] - uv[ls[0]]])
        s = np.linalg.svd(np.linalg.solve(B.T, D).T, compute_uv=False)
        if s[1] > 1e-12:
            per.setdefault(t.polygon_index, []).append((s[0] / s[1], math.sqrt(s[0] * s[1]) * res, 0.5 * l1 * ly))
    neg = 0
    for p in me.polygons:
        q = uv[p.loop_start:p.loop_start + p.loop_total]
        if 0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]) < -1e-9:
            neg += 1
    an, dn, ar = [], [], []
    for v in per.values():
        a_ = np.array([z[2] for z in v]); an.append(max(z[0] for z in v))
        dn.append(float(np.average([z[1] for z in v], weights=a_))); ar.append(a_.sum())
    an, dn, ar = map(np.array, (an, dn, ar)); w = ar / ar.sum(); dm = float(np.average(dn, weights=ar))
    return {'neg': neg, 'ov': len(overlap_pairs(o)), 'a15': float(w[an > 1.5].sum()),
            'cv': float(np.sqrt(np.average((dn - dm) ** 2, weights=ar)) / dm),
            'rmin': float(dn.min() / np.median(dn)), 'islands': uv_island_count(me), 'shells': shell_count(me)}
