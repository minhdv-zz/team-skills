"""Strip UV for rope/tube parts + packing into the free area of an existing UV layout.

Verified in Blender 5.3 on Miniport (2026-11-19, 41 rope components, 2434 faces). Reference section 16 explains
the method, the measured results and the limits. Run inside Blender (Object Mode):
    ns = {}; exec(open(PATH).read(), ns)
    isl = ns['build_islands'](obj, face_ids, key, mode)        # dry run, nothing written
Everything is in WORLD units (matrix_world applied to a scratch bmesh); the mesh is never modified until
write_uv() is called. Back up all UVs first (np.savez of foreach_get 'uv').
"""
import bpy, bmesh, numpy as np, math, heapq, collections, mathutils


# ---------- scratch mesh ----------
def build_bm(o):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table(); bm.edges.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    M = o.matrix_world
    for v in bm.verts: v.co = M @ v.co
    return bm


def edge_components(bm):
    """Connected components by shared EDGE (vertex-connected merges parts that only touch at a vertex)."""
    seen = set(); out = []
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; seen.add(f.index); c = []
        while st:
            x = st.pop(); c.append(x.index)
            for e in x.edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); st.append(g)
        out.append(sorted(c))
    return out


def sgn_area(poly):
    return 0.5 * sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1]
                     for i in range(len(poly)))


# ---------- A. quad grid strip (tubes, hoops, coils) ----------
def lift_groups(bm, faces):
    """Lift quads to integer grid coords {face: {vert: (a,b)}}. Phase 1 walks only along b, phase 2 along a from
    the whole column, so the wrap-around cut is ONE straight line (a plain BFS gives a staircase seam)."""
    F = set(faces); Q = {fi for fi in faces if len(bm.faces[fi].verts) == 4}
    done = set(); groups = []

    def init(fi):
        L = list(bm.faces[fi].loops)
        return {L[0].vert.index: (0, 0), L[1].vert.index: (1, 0), L[2].vert.index: (1, 1), L[3].vert.index: (0, 1)}

    def cross(q, l, co):
        e = l.edge
        if len(e.link_faces) != 2: return None
        nb = [g for g in e.link_faces if g.index != q][0]
        if nb.index not in Q or nb.index not in F or nb.index in done: return None
        cq = co[q]; va = l.vert.index; vb = l.link_loop_next.vert.index; vd = l.link_loop_prev.vert.index
        ca, cb, cd = cq[va], cq[vb], cq[vd]; nin = (cd[0] - ca[0], cd[1] - ca[1])
        nl = [x for x in nb.loops if x.edge.index == e.index][0]
        if nl.vert.index == vb:
            x = nl.link_loop_next.link_loop_next.vert.index; y = nl.link_loop_prev.vert.index
        else:   # neighbour winding reversed
            y = nl.link_loop_next.link_loop_next.vert.index; x = nl.link_loop_prev.vert.index
        return nb.index, nin, {va: ca, vb: cb, x: (ca[0] - nin[0], ca[1] - nin[1]), y: (cb[0] - nin[0], cb[1] - nin[1])}

    for seed in sorted(Q):
        if seed in done: continue
        co = {seed: init(seed)}; done.add(seed)
        dq = collections.deque([seed]); col = [seed]
        while dq:                                   # phase 1: along b only
            q = dq.popleft()
            for l in bm.faces[q].loops:
                r = cross(q, l, co)
                if r is None or r[1][1] == 0: continue
                nb, nin, c = r; co[nb] = c; done.add(nb); dq.append(nb); col.append(nb)
        dq = collections.deque(col)
        while dq:                                   # phase 2: along a from the whole column
            q = dq.popleft()
            for l in bm.faces[q].loops:
                r = cross(q, l, co)
                if r is None or r[1][1] != 0: continue
                nb, nin, c = r; co[nb] = c; done.add(nb); dq.append(nb)
        groups.append(co)
    return groups


def strip_island(bm, co, label):
    """Rectangle strip: u = longer direction. Column/row widths = mean 3D edge length per grid index."""
    wa = collections.defaultdict(list); hb = collections.defaultdict(list)
    for fi, c in co.items():
        for l in bm.faces[fi].loops:
            ca = c[l.vert.index]; cb = c[l.link_loop_next.vert.index]; ln = (l.vert.co - l.link_loop_next.vert.co).length
            if ca[1] == cb[1] and abs(ca[0] - cb[0]) == 1: wa[min(ca[0], cb[0])].append(ln)
            elif ca[0] == cb[0] and abs(ca[1] - cb[1]) == 1: hb[min(ca[1], cb[1])].append(ln)
    A = [p[0] for c in co.values() for p in c.values()]; B = [p[1] for c in co.values() for p in c.values()]
    a0, a1, b0, b1 = min(A), max(A), min(B), max(B)
    X = {a0: 0.0}
    for a in range(a0, a1): X[a + 1] = X[a] + (sum(wa[a]) / len(wa[a]) if wa.get(a) else 0.0)
    Y = {b0: 0.0}
    for b in range(b0, b1): Y[b + 1] = Y[b] + (sum(hb[b]) / len(hb[b]) if hb.get(b) else 0.0)
    swap = Y[b1] > X[a1]

    def mk(flip):
        out = {}
        for fi, c in co.items():
            lst = []
            for l in bm.faces[fi].loops:
                a, b = c[l.vert.index]; u, v = X[a], Y[b]
                if swap: u, v = v, u
                lst.append((u, -v if flip else v))
            out[fi] = lst
        return out
    uv = mk(False)
    if sum(sgn_area(p) for p in uv.values()) < 0: uv = mk(True)       # all faces must have positive UV area
    return _island(uv, label, 'strip')


def _island(uv, label, kind):
    allp = [p for l in uv.values() for p in l]
    u0 = min(p[0] for p in allp); v0 = min(p[1] for p in allp)
    uv = {fi: [(p[0] - u0, p[1] - v0) for p in l] for fi, l in uv.items()}
    return dict(label=label, kind=kind, uv=uv, faces=sorted(uv),
                w=max(p[0] for l in uv.values() for p in l), h=max(p[1] for l in uv.values() for p in l))


# ---------- B. cylindrical projection for a straight tube whose body faces are long ----------
def cyl_islands(bm, faces, label, ext_thresh=0.5):
    """Body = faces spanning >= ext_thresh of the tube length (T-vertices / pentagons are fine here).
    u = axial coordinate, v = unwrapped angle * mean radius. Returns (body islands, leftover face ids)."""
    vs = sorted({v.index for fi in faces for v in bm.faces[fi].verts})
    P = np.array([tuple(bm.verts[v].co) for v in vs]); c = P.mean(0)
    ax = np.linalg.svd(P - c)[2][0]; pr = (P - c) @ ax; L = pr.max() - pr.min()
    body = [fi for fi in faces
            if (lambda q: (max(q) - min(q)) / L)([(np.array(v.co) - c) @ ax for v in bm.faces[fi].verts]) >= ext_thresh]
    rest = [fi for fi in faces if fi not in set(body)]
    bv = sorted({v.index for fi in body for v in bm.faces[fi].verts})
    PB = np.array([tuple(bm.verts[v].co) for v in bv]); cb = PB.mean(0); ax = np.linalg.svd(PB - cb)[2][0]
    ref = np.array([1.0, 0, 0]) if abs(ax[0]) < 0.9 else np.array([0, 1.0, 0])
    e1 = np.cross(ax, ref); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    th, rr, uu = {}, [], {}
    for v in bv:
        d = np.array(bm.verts[v].co) - cb
        th[v] = math.atan2(d @ e2, d @ e1); rr.append(math.hypot(d @ e1, d @ e2)); uu[v] = d @ ax
    rmean = float(np.mean(rr)); wrap = lambda x: (x + math.pi) % (2 * math.pi) - math.pi
    B = set(body); done = set(); isl = []
    for seed in body:
        if seed in done: continue
        f = bm.faces[seed]; v0 = f.verts[0].index
        faceL = {seed: {v.index: th[v0] + wrap(th[v.index] - th[v0]) for v in f.verts}}
        done.add(seed); dq = collections.deque([seed])
        while dq:
            q = dq.popleft()
            for l in bm.faces[q].loops:
                if len(l.edge.link_faces) != 2: continue
                nb = [g for g in l.edge.link_faces if g.index != q][0]
                if nb.index not in B or nb.index in done: continue
                s = l.vert.index; Ls = faceL[q][s]
                faceL[nb.index] = {v.index: Ls + wrap(th[v.index] - th[s]) for v in nb.verts}
                done.add(nb.index); dq.append(nb.index)
        mk = lambda fl: {fi: [(uu[v.index], (-1 if fl else 1) * d[v.index] * rmean) for v in bm.faces[fi].verts]
                         for fi, d in faceL.items()}
        uv = mk(False)
        if sum(sgn_area(p) for p in uv.values()) < 0: uv = mk(True)
        isl.append(_island(uv, '%s.body%d' % (label, len(isl)), 'strip'))
    return isl, rest


# ---------- C. face-unit isometric tree unfold (caps, knots, clamps, any leftover) ----------
def _tri_sep(t1, t2, eps):
    for tri in (t1, t2):
        for i in range(3):
            a = tri[i]; b = tri[(i + 1) % 3]; ax = (-(b[1] - a[1]), b[0] - a[0]); l = math.hypot(*ax)
            if l < 1e-14: continue
            ax = (ax[0] / l, ax[1] / l)
            p1 = [p[0] * ax[0] + p[1] * ax[1] for p in t1]; p2 = [p[0] * ax[0] + p[1] * ax[1] for p in t2]
            if max(p1) <= min(p2) + eps or max(p2) <= min(p1) + eps: return False
    return True


def _local2d(f):
    vs = [np.array(v.co) for v in f.verts]; n = np.zeros(3)
    for i in range(len(vs)): n += np.cross(vs[i], vs[(i + 1) % len(vs)])
    ln = np.linalg.norm(n); n = n / ln if ln > 1e-14 else np.array([0, 0, 1.0])
    c = np.mean(vs, 0); ex = vs[1] - vs[0]; ex = ex - n * (ex @ n); ex /= max(np.linalg.norm(ex), 1e-14); ey = np.cross(n, ex)
    return [((v - c) @ ex, (v - c) @ ey) for v in vs], n


def _tess(p):
    if len(p) == 3: return [(0, 1, 2)]
    r = mathutils.geometry.tessellate_polygon([[mathutils.Vector((q[0], q[1], 0)) for q in p]])
    return [tuple(t) for t in r] if r else [(0, k, k + 1) for k in range(1, len(p) - 1)]


def unfold_region(bm, faces, label, kind='leftover', eps=1e-6):
    """Each face is placed rigidly across a shared manifold edge (lowest dihedral first); a face that would
    overlap its island starts a new island. Non-planar quads are projected, so shared vertices of neighbours can
    disagree by ~0.002 unit: run snap_corners() afterwards."""
    F = set(faces); loc = {}; nrm = {}
    for fi in faces: loc[fi], nrm[fi] = _local2d(bm.faces[fi])
    adj = {fi: [] for fi in faces}
    for fi in faces:
        for l in bm.faces[fi].loops:
            e = l.edge; lf = [g.index for g in e.link_faces if g.index in F]
            if len(e.link_faces) == 2 and len(lf) == 2:            # edges shared by 3+ faces are never crossed
                nb = [g for g in lf if g != fi][0]
                adj[fi].append((nb, e.index, math.acos(max(-1, min(1, float(nrm[fi] @ nrm[nb]))))))
    placed = {}; islands = []; area = {fi: bm.faces[fi].calc_area() for fi in faces}
    for s in sorted(faces, key=lambda i: -area[i]):
        if s in placed: continue
        isl = len(islands); pts = [tuple(p) for p in loc[s]]
        placed[s] = dict(pts=pts, tris=[tuple(pts[k] for k in t) for t in _tess(pts)])
        members = [s]; heap = []
        push = lambda t: [heapq.heappush(heap, (a, nb, t, ei)) for (nb, ei, a) in adj[t] if nb not in placed]
        push(s)
        while heap:
            _, nb, fr, ei = heapq.heappop(heap)
            if nb in placed: continue
            e = bm.edges[ei]; va, vb = e.verts[0].index, e.verts[1].index
            vf = [v.index for v in bm.faces[fr].verts]; vn = [v.index for v in bm.faces[nb].verts]
            Pa = np.array(placed[fr]['pts'][vf.index(va)]); Pb = np.array(placed[fr]['pts'][vf.index(vb)])
            la = np.array(loc[nb][vn.index(va)]); lb = np.array(loc[nb][vn.index(vb)])
            dP = Pb - Pa; dl = lb - la; th = math.atan2(dP[1], dP[0]) - math.atan2(dl[1], dl[0])
            c_, s_ = math.cos(th), math.sin(th); res = None
            for refl in (False, True):                              # reflect only if winding is inconsistent
                d = dl / np.linalg.norm(dl); n2 = np.array([-d[1], d[0]])

                def tr(p):
                    q = np.array(p) - la
                    if refl: q = q - 2 * (q @ n2) * n2
                    return Pa + np.array([c_ * q[0] - s_ * q[1], s_ * q[0] + c_ * q[1]])
                pts = [tuple(tr(p)) for p in loc[nb]]
                ex = dP / np.linalg.norm(dP); ey = np.array([-ex[1], ex[0]])
                if ((np.mean(pts, 0) - Pa) @ ey) * ((np.mean(placed[fr]['pts'], 0) - Pa) @ ey) < 0: res = pts; break
            if res is None: continue
            tr3 = [tuple(res[k] for k in t) for t in _tess(res)]
            if any(_tri_sep(ta, tb, eps) for m in members if m != fr for ta in tr3 for tb in placed[m]['tris']): continue
            placed[nb] = dict(pts=res, tris=tr3); members.append(nb); push(nb)
        islands.append(members)
    out = []
    for isl, members in enumerate(islands):
        out.append(_island({m: list(placed[m]['pts']) for m in members}, '%s.%d' % (label, isl), kind))
    return out


def snap_corners(bm, islands, tol=0.03):
    """Make every corner of one 3D vertex that lies within tol (world units, ~0.6 px at 20 px/unit) of another
    corner of the same vertex share one coordinate. Needed for Blender's select_overlap (see reference 16.4)."""
    for i in islands:
        if i['kind'] == 'strip': continue
        g = collections.defaultdict(list)
        for fi, l in i['uv'].items():
            for j, v in enumerate(bm.faces[fi].verts): g[v.index].append((fi, j))
        uv = {fi: list(l) for fi, l in i['uv'].items()}
        for lst in g.values():
            pts = [uv[fi][j] for fi, j in lst]; used = [False] * len(pts)
            for a in range(len(pts)):
                if used[a]: continue
                cl = [b for b in range(len(pts)) if not used[b] and math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]) < tol]
                m = (sum(pts[b][0] for b in cl) / len(cl), sum(pts[b][1] for b in cl) / len(cl))
                for b in cl: used[b] = True; uv[lst[b][0]][lst[b][1]] = m
        i['uv'] = uv


def split_negative_faces(islands):
    """Leftover islands with reversed-winding faces: give each negative face its own mirrored island (no flips)."""
    out = []
    for i in islands:
        if i['kind'] == 'strip': out.append(i); continue
        s = {fi: sgn_area(l) for fi, l in i['uv'].items()}
        neg = [f for f, v in s.items() if v < 0]; pos = [f for f, v in s.items() if v >= 0]
        if not neg: out.append(i); continue
        mir = len(neg) > len(pos)
        if mir: pos, neg = neg, pos
        mk = lambda fs, m, lab: _island({fi: [(p[0], -p[1]) if m else p for p in i['uv'][fi]] for fi in fs}, lab, i['kind'])
        out.append(mk(pos, mir, i['label'] + 'p'))
        out += [mk([fi], not mir, i['label'] + 'n%d' % n) for n, fi in enumerate(neg)]
    return out


def build_islands(o, faces, key, mode):
    """mode: 'grid' (all-quad tube/hoop/coil; caps become leftovers), 'cyl' (straight tube + ragged end),
    'generic' (unfold only). Returns islands in WORLD units, origin at 0,0."""
    bm = build_bm(o); out = []; left = []
    if mode == 'grid':
        used = set()
        for gi, co in enumerate(lift_groups(bm, faces)):
            if len(co) >= 6: out.append(strip_island(bm, co, '%s.strip%d' % (key, gi))); used |= set(co)
        left = [f for f in faces if f not in used]
    elif mode == 'cyl':
        isl, left = cyl_islands(bm, faces, key); out += isl
    else:
        left = list(faces)
    L = set(left); seen = set()
    for fi in left:
        if fi in seen: continue
        comp = []; st = [fi]; seen.add(fi)
        while st:
            x = st.pop(); comp.append(x)
            for e in bm.faces[x].edges:
                for g in e.link_faces:
                    if g.index in L and g.index not in seen: seen.add(g.index); st.append(g.index)
        out += unfold_region(bm, sorted(comp), '%s.left%d' % (key, len(out)))
    out = split_negative_faces(out); snap_corners(bm, out)
    for i in out:
        i['key'] = key; i['obj'] = o.name; i['area3d'] = sum(bm.faces[f].calc_area() for f in i['faces'])
        i['w'] = max(p[0] for l in i['uv'].values() for p in l); i['h'] = max(p[1] for l in i['uv'].values() for p in l)
    bm.free()
    return out


# ---------- D. pack rectangles into the FREE area of an existing layout (90 degree rotation only) ----------
def occupancy_4096(exclude, uv_name='map1', R=4096, bleed=0.02):
    """Raster of every UV triangle except exclude={objname: set(face ids)}; True = occupied."""
    occ = np.zeros((R, R), bool)
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        me = o.data; me.calc_loop_triangles(); ex = exclude.get(o.name, ())
        U = np.empty(len(me.loops) * 2); me.uv_layers[uv_name].data.foreach_get('uv', U); U = U.reshape(-1, 2)
        for lt in me.loop_triangles:
            if lt.polygon_index in ex: continue
            P = U[list(lt.loops)] * R
            x0 = int(max(0, np.floor(P[:, 0].min() - .5))); x1 = int(min(R - 1, np.ceil(P[:, 0].max() + .5)))
            y0 = int(max(0, np.floor(P[:, 1].min() - .5))); y1 = int(min(R - 1, np.ceil(P[:, 1].max() + .5)))
            if x1 < x0 or y1 < y0: continue
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); a, b, c = P
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-12: continue
            l1 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
            l2 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
            occ[y0:y1 + 1, x0:x1 + 1] |= (l1 >= -bleed) & (l2 >= -bleed) & (1 - l1 - l2 >= -bleed)
    return occ


def free_mask(occ4096, pad=3, S=2048):
    """Downsample to S, dilate by pad px, block the UV border. True = NOT usable."""
    o = occ4096.reshape(S, occ4096.shape[0] // S, S, occ4096.shape[0] // S).any(axis=(1, 3))
    ii = np.zeros((S + 1, S + 1), np.int32); ii[1:, 1:] = o.astype(np.int32).cumsum(0).cumsum(1)
    y0 = np.clip(np.arange(S) - pad, 0, S); y1 = np.clip(np.arange(S) + pad + 1, 0, S)
    A = ii[y1] - ii[y0]; box = A[:, y1] - A[:, y0]          # square window, same index vector for x
    d = box > 0
    d[:pad, :] = d[-pad:, :] = True; d[:, :pad] = d[:, -pad:] = True
    return d


def pack_rects(rects, occ, m=12):
    """rects: [(id, w_px, h_px)] incl. gap. Best fit (fewest free pixels in an m px ring), longest first.
    Returns ({id: (x, y, rot)}, [failed ids], occ_after). rot=1 means rotated 90 degrees."""
    S = occ.shape[0]; occ = occ.copy(); res = {}; fail = []
    for (i, w, h) in sorted(rects, key=lambda r: -max(r[1], r[2]) - 1e-4 * r[1] * r[2]):
        ii = np.zeros((S + 1, S + 1), np.int32); ii[1:, 1:] = occ.astype(np.int32).cumsum(0).cumsum(1); best = None
        for rot, (ww, hh) in ((0, (w, h)), (1, (h, w))):
            ww = int(math.ceil(ww)); hh = int(math.ceil(hh))
            if ww > S or hh > S: continue
            win = ii[hh:, ww:] - ii[:S + 1 - hh, ww:] - ii[hh:, :S + 1 - ww] + ii[:S + 1 - hh, :S + 1 - ww]
            ok = np.argwhere(win == 0)
            if len(ok) == 0: continue
            ys, xs = ok[:, 0], ok[:, 1]
            y0 = np.clip(ys - m, 0, S); y1 = np.clip(ys + hh + m, 0, S); x0 = np.clip(xs - m, 0, S); x1 = np.clip(xs + ww + m, 0, S)
            ring = (y1 - y0) * (x1 - x0) - (ii[y1, x1] - ii[y0, x1] - ii[y1, x0] + ii[y0, x0]) - ww * hh
            k = int(np.argmin(ring + 1e-6 * (ys * S + xs)))
            if best is None or ring[k] < best[0]: best = (float(ring[k]), rot, int(xs[k]), int(ys[k]), ww, hh)
        if best is None: fail.append(i); continue
        _, rot, x, y, ww, hh = best; occ[y:y + hh, x:x + ww] = True; res[i] = (x, y, rot)
    return res, fail, occ


def place(isl, xyrot, d, gap=3, S=2048.0):
    """World-unit island -> normalised UV at d px per unit. Rotation (u,v)->(h-v,u) keeps orientation."""
    x, y, rot = xyrot; h = isl['h']; off = gap / 2.0; out = {}
    for fi, l in isl['uv'].items():
        out[fi] = [((x + off + (h - v) * d) / S, (y + off + u * d) / S) if rot else ((x + off + u * d) / S, (y + off + v * d) / S)
                   for (u, v) in l]
    return out


def write_uv(placements, uv_name='map1'):
    """placements: [(objname, {face: [(u,v), ...]})]. Writes only those loops (Object Mode)."""
    by = collections.defaultdict(list)
    for on, pl in placements: by[on].append(pl)
    for on, pls in by.items():
        me = bpy.data.objects[on].data
        U = np.empty(len(me.loops) * 2); me.uv_layers[uv_name].data.foreach_get('uv', U); U = U.reshape(-1, 2)
        for pl in pls:
            for fi, l in pl.items():
                p = me.polygons[fi]; assert len(l) == p.loop_total
                for j, uv in enumerate(l): U[p.loop_start + j] = uv
        me.uv_layers[uv_name].data.foreach_set('uv', U.ravel()); me.update()
