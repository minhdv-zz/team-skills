"""Gravity-oriented isometric tree unfold + weld + orient (reference section 18, SKILL.md rules 28-31).

Written in meters; one island per shell (cut only where needed), isometric (anisotropy about 1.0),
world "up" kept toward +v on steep faces so a tiling brick/plank texture runs horizontally.
Tested in Blender 5.3 over the MCP on one hard-surface tower (725 faces, 57 shells; objects at identity scale).
NOT tested on scaled hierarchies (use world coordinates via matrix_world: geo() already does) or on n-gon heavy meshes
(local_coords/tri test assume tris and quads).

Usage (Object Mode, read-only until write_uv):
    exec(open('<skill>/references/gravity_unfold_uv.py').read())
    G = geo(obj); S = shells(G)
    for fl in S:
        r = best_unfold(G, fl); weld(G, r)               # r['comps'] = islands, r['P2'] = face -> Nx2 coords (m)
        items += [((fl[0], ci), orient(G, r['P2'], c), c) for ci, c in enumerate(r['comps'])]
    placed, (W, H) = place_comps(items)                  # shelf layout, meters
    write_uv(obj, G, placed, k=0.02)                     # k = UV units per meter, the SAME k for every object
    seams_from_uv(obj)                                   # seams = real UV discontinuities
    then pack_islands(rotate=False, margin_method='FRACTION', margin=0.002) (see reference 18.4)
Orbit stacking: set STATE['ORB'] (orbit id per face, orbit_stack_uv.c4_orbits) and update STATE['PRE'] with
r['placed'] after each shell; reset both to None / frozenset() before the next object.

Scale-dependent defaults (meters): R0 = scene radius for the "inner edge" seam bias, min_area = smallest face
that may trigger an orientation cut (0.03 m2), overlap eps 1e-4 m.
"""
import bpy, math, heapq, random, collections
import numpy as np

R0 = 1.45
STATE = {'ORB': None, 'PRE': frozenset()}


def geo(o):
    me, M = o.data, o.matrix_world
    co = np.array([(M @ v.co)[:] for v in me.vertices])
    polys = [list(p.vertices) for p in me.polygons]
    loops = [list(p.loop_indices) for p in me.polygons]
    em = collections.defaultdict(list)
    for fi, vs in enumerate(polys):
        for i in range(len(vs)):
            a, b = vs[i], vs[(i + 1) % len(vs)]
            em[(min(a, b), max(a, b))].append(fi)
    N, AR = [], []
    for vs in polys:
        P = co[vs]; n = np.zeros(3)
        for i in range(len(vs)):
            n += np.cross(P[i], P[(i + 1) % len(vs)])
        a = np.linalg.norm(n); AR.append(a / 2)
        N.append(n / a if a > 1e-18 else np.array([0, 0, 1.0]))
    return dict(co=co, polys=polys, loops=loops, em=em, N=N, AR=AR, nf=len(polys))


def shells(G):
    """edge-connected face groups, largest area first"""
    par = list(range(G['nf']))
    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]; a = par[a]
        return a
    for lst in G['em'].values():
        for f in lst[1:]:
            par[find(f)] = find(lst[0])
    d = collections.defaultdict(list)
    for f in range(G['nf']):
        d[find(f)].append(f)
    return sorted(d.values(), key=lambda l: -sum(G['AR'][f] for f in l))


def root_frame(n):
    """(x, y) in the face plane: y = world up projected into the plane (steep faces), else x = world X"""
    up = np.array([0, 0, 1.0]) - n * n[2]
    if np.linalg.norm(up) > 0.3:
        y = up / np.linalg.norm(up); x = np.cross(y, n)
    else:
        x0 = np.array([1.0, 0, 0]); x = x0 - n * (x0 @ n); x /= np.linalg.norm(x); y = np.cross(n, x)
    return x, y


def local_coords(G, f, frame=None):
    P = G['co'][G['polys'][f]]; n = G['N'][f]
    if frame is None:
        x = None
        for i in range(1, len(P)):
            d = P[i] - P[0]
            if np.linalg.norm(d) > 1e-12:
                x = d / np.linalg.norm(d); break
        y = np.cross(n, x)
    else:
        x, y = frame
    return np.array([[(p - P[0]) @ x, (p - P[0]) @ y] for p in P])


def unfold_shell(G, fl, forbid=frozenset(), seed=0, mode='angle', bias=True, orient_thr=35.0, min_area=0.03):
    """Prim tree on the face-dual graph. Weight = dihedral angle + seam-hiding bias (low and inner edges are cut first)
    - 0.15 for edges between two steep faces (keeps the sides of a post in one upright row).
    orient_thr: refuse to place a face of area >= min_area whose UV orientation would be more than this many degrees off
    its gravity frame (steep faces) or axis frame (flat faces); it starts a new island instead. None = off.
    With STATE['ORB'] set, a face is skipped when any face of its orbit is already placed (symmetry stacking)."""
    co, polys, N, AR, em = G['co'], G['polys'], G['N'], G['AR'], G['em']
    fs = set(fl); rnd = random.Random(seed)
    zs = np.array([co[v][2] for f in fl for v in polys[f]]); zmin, zmax = zs.min(), zs.max()
    ORB, PRE = STATE['ORB'], STATE['PRE']
    ok = (lambda f: ORB[f]) if ORB is not None else (lambda f: f)
    adj = {f: [] for f in fl}; W = {}
    for f in fl:
        vs = polys[f]
        for i in range(len(vs)):
            a, b = vs[i], vs[(i + 1) % len(vs)]; key = (min(a, b), max(a, b)); lst = em[key]
            if len(lst) != 2 or key in forbid or lst[0] != f:
                continue
            f1, f2 = lst
            if f2 not in fs:
                continue
            ang = math.acos(max(-1, min(1, float(N[f1] @ N[f2]))))
            mid = (co[key[0]] + co[key[1]]) / 2
            low = 1 - (mid[2] - zmin) / (zmax - zmin + 1e-9)
            inner = 1 - min(1, math.hypot(mid[0], mid[1]) / R0)
            down = 0.1 if min(N[f1][2], N[f2][2]) < -0.7 else 0.0
            lat = -0.15 if (bias and abs(N[f1][2]) < 0.7 and abs(N[f2][2]) < 0.7) else 0.0
            w = ang + (0.05 * low + 0.05 * inner + down + lat if bias else 0.0) if mode == 'angle' else rnd.random()
            W[key] = w
            adj[f1].append((w, f2, key)); adj[f2].append((w, f1, key))
    P2 = {}; parent = {}; tree = set(); comps = []; placed = set(PRE)
    for s in sorted(fl, key=lambda f: (abs(N[f][2]) >= 0.5, -AR[f])):      # steep faces become roots first
        if ok(s) in placed:
            continue
        placed.add(ok(s)); comps.append([s]); parent[s] = -1
        P2[s] = local_coords(G, s, root_frame(N[s])); h = []
        def push(f):
            for w, g, key in adj[f]:
                if ok(g) not in placed:
                    heapq.heappush(h, (w, rnd.random(), f, g, key))
        push(s)
        while h:
            w, _, pf, cf, key = heapq.heappop(h)
            if ok(cf) in placed:
                continue
            a, b = key; pv, cv = polys[pf], polys[cf]
            pa, pb = P2[pf][pv.index(a)], P2[pf][pv.index(b)]
            Lc0 = local_coords(G, cf)
            def attach(Lc):
                la, lb = Lc[cv.index(a)], Lc[cv.index(b)]
                v1, v2 = lb - la, pb - pa
                th = math.atan2(v2[1], v2[0]) - math.atan2(v1[1], v1[0])
                R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
                return (Lc - la) @ R.T + pa, R
            C, Rm = attach(Lc0); ed = pb - pa
            side = lambda Z: ed[0] * (Z.mean(0) - pa)[1] - ed[1] * (Z.mean(0) - pa)[0]
            mirrored = side(P2[pf]) * side(C) > 0                     # neighbour with reversed winding: mirror it
            if mirrored:
                C, Rm = attach(Lc0 * np.array([1, -1]))
            if orient_thr is not None and AR[cf] >= min_area:
                nc = N[cf]; P3 = co[cv]
                e3 = next(P3[i] - P3[0] for i in range(1, len(P3)) if np.linalg.norm(P3[i] - P3[0]) > 1e-12)
                xc = e3 / np.linalg.norm(e3); yc = np.cross(nc, xc)
                flip = np.array([1, -1]) if mirrored else np.array([1, 1])
                upv = np.array([0, 0, 1.0]) - nc * nc[2]
                if np.linalg.norm(upv) > 0.3:
                    d = (np.array([upv @ xc, upv @ yc]) * flip) @ Rm.T
                    err = abs(math.degrees(math.atan2(d[0], d[1])))       # angle between the image of "up" and +v
                else:
                    xv = np.array([1.0, 0, 0]) - nc * nc[0]
                    d = (np.array([xv @ xc, xv @ yc]) * flip) @ Rm.T
                    ang = math.degrees(math.atan2(d[1], d[0])) % 90; err = min(ang, 90 - ang) * 2.0
                if err > orient_thr:
                    continue
            P2[cf] = C; parent[cf] = pf; comps[-1].append(cf); tree.add(key); placed.add(ok(cf)); push(cf)
    return dict(P2=P2, comps=comps, parent=parent, tree=tree, W=W, placed=placed - set(PRE))


def tri_overlap_pairs(P2, comp, eps=1e-4, grid=64):
    Q, fid = [], []
    for f in comp:
        P = P2[f]
        for k in range(1, len(P) - 1):
            Q.append(P[[0, k, k + 1]]); fid.append(f)
    Q = np.array(Q); lo, hi = Q.min(1), Q.max(1)
    cells = collections.defaultdict(list)
    cs = max((hi.max() - lo.min()) / grid, 1e-6)
    for i in range(len(Q)):
        for gx in range(int(math.floor(lo[i, 0] / cs)), int(math.floor(hi[i, 0] / cs)) + 1):
            for gy in range(int(math.floor(lo[i, 1] / cs)), int(math.floor(hi[i, 1] / cs)) + 1):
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
    sa = set(pa); lca = next((x for x in pb if x in sa), None)
    if lca is None:
        return []
    ra, rb = pa[:pa.index(lca) + 1], pb[:pb.index(lca) + 1]
    return [(ra[i], ra[i + 1]) for i in range(len(ra) - 1)] + [(rb[i], rb[i + 1]) for i in range(len(rb) - 1)]


def _score(r):
    pr = []
    for comp in r['comps']:
        pr += tri_overlap_pairs(r['P2'], comp)
    return (len(pr), len(r['comps'])), pr


def best_unfold(G, fl, max_cuts=40, tries=30):
    """Angle tree; on overlap try each tree edge on the path between the first overlapping pair (lookahead) and keep the cut with
    the lowest (overlap pairs, islands); if cuts were needed, also try `tries` random trees. The greedy rule of
    tree_unfold_uv.py (cut the largest angle on the path) shattered a 8-sided pole into 8 single-face islands."""
    forbid = set(); r = unfold_shell(G, fl); sc, pr = _score(r)
    for _ in range(max_cuts):
        if sc[0] == 0:
            break
        cands = []
        for f1, f2 in _tree_path(pr[0][0], pr[0][1], r['parent']):
            s_ = set(G['polys'][f1]) & set(G['polys'][f2])
            key = tuple(sorted(s_)) if len(s_) == 2 else None
            if key is not None and key not in forbid and key in r['W']:
                cands.append(key)
        if not cands:
            break
        res = []
        for key in cands:
            r2 = unfold_shell(G, fl, frozenset(forbid | {key})); sc2, pr2 = _score(r2); res.append((sc2, key, r2, pr2))
        res.sort(key=lambda t: t[0])
        sc, key, r, pr = res[0]; forbid.add(key)
    r['forbid'] = forbid; r['overlap'] = sc[0]
    if len(r['comps']) > 1 or sc[0] > 0:
        for s in range(1, tries + 1):
            r2 = unfold_shell(G, fl, frozenset(), seed=s, mode='rand'); sc2, _ = _score(r2)
            if sc2 < (r['overlap'], len(r['comps'])):
                r2['forbid'] = set(); r2['overlap'] = sc2[0]; r = r2
                if sc2 == (0, 1):
                    break
    return r


def weld(G, r):
    """Average the UV of all corners of one vertex that are joined through tree edges. Non-planar quads leave ~0.1 mm gaps
    between shared-edge UVs and pack_islands then tears the island. Returns the largest move in meters."""
    P2 = r['P2']; par = {}
    def find(a):
        par.setdefault(a, a)
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for cf, pf in r['parent'].items():
        if pf == -1:
            continue
        sh = set(G['polys'][cf]) & set(G['polys'][pf])
        for k in [k for k in r['tree'] if k[0] in sh and k[1] in sh and cf in G['em'][k] and pf in G['em'][k]]:
            for v in k:
                par[find((cf, v))] = find((pf, v))
    cls = {}
    for f in P2:
        for i, v in enumerate(G['polys'][f]):
            cls.setdefault(find((f, v)), []).append((f, i))
    moved = 0.0
    for members in cls.values():
        if len(members) < 2:
            continue
        m = np.mean([P2[f][i] for f, i in members], axis=0)
        for f, i in members:
            moved = max(moved, float(np.hypot(*(P2[f][i] - m)))); P2[f][i] = m
    return moved


def orient(G, P2, comp):
    """Rigid rotation of one island: dominant edge direction to the axes (4-theta circular mean, length weighted), then the
    90-degree step that points the area-weighted mean of world-up toward +v."""
    s4 = 0j
    for f in comp:
        P = P2[f]
        for i in range(len(P)):
            d = P[(i + 1) % len(P)] - P[i]; l = np.hypot(*d)
            if l > 1e-9:
                s4 += l * np.exp(4j * math.atan2(d[1], d[0]))
    th = -np.angle(s4) / 4 if abs(s4) > 1e-9 else 0.0
    R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
    P2n = {f: P2[f] @ R.T for f in comp}; g = np.zeros(2)
    for f in comp:
        n = G['N'][f]; u3 = np.array([0, 0, 1.0]) - n * n[2]
        if np.linalg.norm(u3) < 0.3:
            continue
        P = G['co'][G['polys'][f]]; e3 = P[1] - P[0]; x3 = e3 / np.linalg.norm(e3); y3 = np.cross(n, x3)
        Q = P2n[f]; eu = Q[1] - Q[0]; xu = eu / np.linalg.norm(eu); yu = np.array([-xu[1], xu[0]])
        q = Q - Q[0]; sa = 0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]); sg = 1.0 if sa >= 0 else -1.0
        g += G['AR'][f] * ((u3 @ x3) * xu + (u3 @ y3) * sg * yu)
    if np.linalg.norm(g) > 1e-6:
        k = round((90 - math.degrees(math.atan2(g[1], g[0]))) / 90.0)
        t2 = math.radians(90 * k); R2 = np.array([[math.cos(t2), -math.sin(t2)], [math.sin(t2), math.cos(t2)]])
        P2n = {f: P2n[f] @ R2.T for f in comp}
    return P2n


def place_comps(items, gap=0.03, rowW=None):
    """items: [(key, P2 dict, comp faces)] -> ({face: coords on shelves (m)}, (width, height))"""
    boxes = []
    for key, P2, comp in items:
        pts = np.vstack([P2[f] for f in comp]); mn, mx = pts.min(0), pts.max(0)
        boxes.append((key, P2, comp, mn, mx - mn))
    boxes.sort(key=lambda b: -b[4][1])
    tot = sum((b[4][0] + gap) * (b[4][1] + gap) for b in boxes)
    rowW = rowW or math.sqrt(tot) * 1.4
    x = y = rowH = 0.0; out = {}
    for key, P2, comp, mn, sz in boxes:
        if x > 0 and x + sz[0] > rowW:
            x = 0.0; y += rowH + gap; rowH = 0.0
        for f in comp:
            out[f] = P2[f] - mn + np.array([x, y])
        x += sz[0] + gap; rowH = max(rowH, sz[1])
    return out, (rowW, y + rowH)


def write_uv(o, G, facecoords, k, uvname='UVMap'):
    """facecoords: {face: coords in meters}; k = UV units per meter (use one k for every object so density is shared)"""
    me = o.data
    layer = me.uv_layers.get(uvname) or me.uv_layers.new(name=uvname)
    me.uv_layers.active = layer
    uv = np.zeros((len(me.loops), 2))
    for f, P in facecoords.items():
        for i, l in enumerate(G['loops'][f]):
            uv[l] = P[i] * k
    layer.data.foreach_set('uv', uv.ravel()); me.update()


def seams_from_uv(o, tol=1e-6):
    """Mark as seam every edge whose two faces have different UVs at its ends (and every edge with 3+ faces). Returns the count."""
    me = o.data; U = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', U); U = U.reshape(-1, 2)
    em = collections.defaultdict(list)
    for p in me.polygons:
        k = p.loop_total
        for i in range(k):
            la, lb = p.loop_start + i, p.loop_start + (i + 1) % k; a, b = me.loops[la].vertex_index, me.loops[lb].vertex_index
            em[(min(a, b), max(a, b))].append((la, lb, a))
    seam = np.zeros(len(me.edges), bool)
    for e in me.edges:
        key0 = min(e.vertices); lst = em[(key0, max(e.vertices))]
        if len(lst) != 2:
            seam[e.index] = len(lst) > 2; continue
        (a1, b1, v1), (a2, b2, v2) = lst
        ua1, ub1 = (U[a1], U[b1]) if v1 == key0 else (U[b1], U[a1]); ua2, ub2 = (U[a2], U[b2]) if v2 == key0 else (U[b2], U[a2])
        seam[e.index] = not (np.abs(ua1 - ua2).max() < tol and np.abs(ub1 - ub2).max() < tol)
    me.edges.foreach_set('use_seam', seam); me.update(); return int(seam.sum())
