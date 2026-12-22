"""Atlas fill helpers: put a UV island into the free space of an existing atlas, scale it down only as far as needed,
then verify with the EXACT overlap test (reference section 20, SKILL.md rules 36-41). Level_5 ship, 2026-12; Blender 5.3.

Needs `uv_qa.py` executed first in the same namespace (uvs, tris_of, overlap_pairs_multi, classify_pairs, uv_edge_islands):
    exec(open('<skill>/references/uv_qa.py').read()); exec(open('<skill>/references/atlas_fill.py').read())

Typical use (Object Mode, one call per step; every function below only READS the scene, the caller writes the UV):
    occ = occupancy(objs, n=1024, skip=move_keys)           # raster of everything except the faces you are moving
    plan = fit_island(tr, occ)                              # tr = (T,3,2) triangles of the island, uv units
    if plan: s, rot_k, delta = plan  ->  new_uv = s*((uv-c)@R(rot_k).T) + delta   (c = centroid of tr)
    pairs_before = pair_set(objs)  (computed on the state BEFORE the step)  ...  new = pair_set(objs) - pairs_before
Raster tests miss thin triangles: ALWAYS finish with `new_cross_pairs` and shrink the moved unit (never send it back).
Thin-triangle guard is built in (vertices, edge mid points and centroid are marked), it reduces but does not remove misses.
"""
import math
import numpy as np


def dilate(a, g):
    out = a.copy()
    for dy in range(-g, g + 1):
        for dx in range(-g, g + 1):
            if (dx == 0 and dy == 0) or dx * dx + dy * dy > g * g + 1:
                continue
            sh = np.zeros_like(a)
            ys = slice(max(dy, 0), a.shape[0] + min(dy, 0)); yd = slice(max(-dy, 0), a.shape[0] + min(-dy, 0))
            xs = slice(max(dx, 0), a.shape[1] + min(dx, 0)); xd = slice(max(-dx, 0), a.shape[1] + min(-dx, 0))
            sh[ys, xs] = a[yd, xd]; out |= sh
    return out


def raster_into(tris, patch, x0, y0, n):
    """bool patch (rows=y, cols=x) in pixels of an n x n atlas, origin of the patch at pixel (x0, y0)"""
    for tri in tris:
        p = tri * n - np.array([x0, y0])
        xa = int(max(math.floor(p[:, 0].min()), 0)); xb = int(min(math.ceil(p[:, 0].max()), patch.shape[1] - 1))
        ya = int(max(math.floor(p[:, 1].min()), 0)); yb = int(min(math.ceil(p[:, 1].max()), patch.shape[0] - 1))
        if xb < xa or yb < ya:
            continue
        xs, ys = np.meshgrid(np.arange(xa, xb + 1) + .5, np.arange(ya, yb + 1) + .5); a, b, c = p
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) > 1e-12:
            l1 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
            l2 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
            patch[ya:yb + 1, xa:xb + 1][(l1 >= 0) & (l2 >= 0) & (1 - l1 - l2 >= 0)] = True
        for q in (p[0], p[1], p[2], (p[0] + p[1]) / 2, (p[1] + p[2]) / 2, (p[0] + p[2]) / 2, p.mean(0)):
            cx, cy = int(q[0]), int(q[1])
            if 0 <= cx < patch.shape[1] and 0 <= cy < patch.shape[0]:
                patch[cy, cx] = True


def occupancy(objs, n=1024, skip=frozenset()):
    """bool n x n raster of every triangle of every object except faces listed in skip as (object index, face index)"""
    occ = np.zeros((n, n), bool)
    for oi, o in enumerate(objs):
        Q, f = tris_of(o)
        for tri, fi in zip(Q, f):
            if (oi, int(fi)) in skip:
                continue
            p = tri * n; x0 = max(int(math.floor(p[:, 0].min())), 0); y0 = max(int(math.floor(p[:, 1].min())), 0)
            x1 = min(int(math.ceil(p[:, 0].max())), n - 1); y1 = min(int(math.ceil(p[:, 1].max())), n - 1)
            if x1 < x0 or y1 < y0:
                continue
            patch = np.zeros((y1 - y0 + 1, x1 - x0 + 1), bool); raster_into(tri[None], patch, x0, y0, n)
            occ[y0:y1 + 1, x0:x1 + 1] |= patch
    return occ


def rotm(k):
    c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][k % 4]
    return np.array([[c, -s], [s, c]], float)


def find_place(t_centered, occ, GR=2, BM=3, HALO=8):
    """Best free position for triangles centred at the origin. GR = gap radius (px, n=1024: 2 px = 4 px at 2048),
    BM = border margin, HALO = how snugly it should sit (more occupied pixels around = better). Returns (x, y, score, x0, y0)
    where the new uv = t_centered + ((x - x0), (y - y0)) / n, or None."""
    n = occ.shape[0]
    p = t_centered * n
    x0 = int(math.floor(p[..., 0].min())) - GR - 1; y0 = int(math.floor(p[..., 1].min())) - GR - 1
    x1 = int(math.ceil(p[..., 0].max())) + GR + 1; y1 = int(math.ceil(p[..., 1].max())) + GR + 1
    h, w = y1 - y0, x1 - x0
    if h >= n - 2 * BM or w >= n - 2 * BM:
        return None
    patch = np.zeros((h, w), bool); raster_into(t_centered, patch, x0, y0, n); m0 = dilate(patch, GR)
    ys, xs = np.nonzero(m0)
    # lower bound must be clipped at 0: a negative slice start wraps around and silently yields no valid position
    lo_x = max(BM - int(xs.min()), 0); hi_x = n - BM - 1 - int(xs.max()); lo_y = max(BM - int(ys.min()), 0); hi_y = n - BM - 1 - int(ys.max())
    if hi_x < lo_x or hi_y < lo_y:
        return None
    M0 = np.zeros((n, n)); M0[:h, :w] = m0; FM = np.conj(np.fft.rfft2(M0))
    c0 = np.fft.irfft2(np.fft.rfft2(occ.astype(float)) * FM, s=(n, n))
    ok = np.zeros((n, n), bool); ok[lo_y:hi_y + 1, lo_x:hi_x + 1] = True; ok &= (c0 < 0.5)
    if not ok.any():
        return None
    ch = np.fft.irfft2(np.fft.rfft2(dilate(occ, HALO).astype(float)) * FM, s=(n, n))
    sc = np.where(ok, ch, -1); k = int(np.argmax(sc)); y, x = divmod(k, n)
    return x, y, float(sc[y, x]), x0, y0


def fit_island(tr, occ, scales=(1.0, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3), rotations=(0,), **kw):
    """Largest scale (and rotation) at which the island fits. Returns (scale, rot_k, delta_uv) with
    new_uv = scale*((uv - centroid) @ rotm(rot_k).T) + delta_uv, or None. Use rotations=(0,1,2,3) only for parts without a texture direction."""
    n = occ.shape[0]; c = tr.reshape(-1, 2).mean(0)
    for s in scales:
        best = None
        for k in rotations:
            t = s * ((tr - c) @ rotm(k).T); r = find_place(t, occ, **kw)
            if r is not None and (best is None or r[2] > best[0][2]):
                best = (r, k)
        if best is not None:
            (x, y, sc, x0, y0), k = best
            return s, k, np.array([x - x0, y - y0]) / n
    return None


def pair_set(objs):
    """exact overlapping triangle-pair set as frozenset((obj, face), (obj, face)); compare before/after a step"""
    return {frozenset(((a, b), (c, d))) for a, b, c, d in overlap_pairs_multi(objs)}


def new_cross_pairs(now, before, unit_of):
    """pairs that appeared since `before` between DIFFERENT units (unit_of maps (obj, face) -> unit id). Pairs inside one unit are
    old stacks whose tolerance flipped after a uniform scale, ignore them."""
    return [p for p in now - before if unit_of[tuple(p)[0]] != unit_of[tuple(p)[1]]]
