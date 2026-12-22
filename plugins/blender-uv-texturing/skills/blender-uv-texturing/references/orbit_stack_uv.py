"""Stack exact rotational repeats (C4 about world Z through the origin) - reference section 18.5, SKILL.md rule 30.

Only for projects where the user allows overlap (rule 17). Rotations keep positive UV area (no mirror, so no flips).
Mirror (D2/D4) symmetry is NOT implemented: a mirrored stack has negative UV area by design (rule 14) and was never built here.
Tested on one tower (725 faces, 828 vertices): 225 orbits, unique area 42.83 m2 of 92.56 m2; tolerance 1e-4 and 2e-2 gave identical orbits.

    exec(open('<skill>/references/orbit_stack_uv.py').read())
    orb, pairs = c4_orbits(G)                    # G = geo(obj) from gravity_unfold_uv.py
    STATE['ORB'] = orb; STATE['PRE'] = frozenset()   # unfold only one face per orbit
    ... per shell: r = best_unfold(G, fl); STATE['PRE'] = STATE['PRE'] | r['placed']
    placed = propagate(G, placed, pairs, orb)    # copy UV to the orbit mates; assert len(placed) == G['nf']
    then pack_islands(merge_overlap=True, rotate=False, ...) so the copies stay on the representative.
"""
import numpy as np, math, collections


def c4_orbits(G, tol=1e-4):
    """face orbit ids under rotation by 90/180/270 degrees about Z. Returns (orb, pairs) with pairs = (f, g, k, corner map f->g)."""
    co = G['co']; polys = G['polys']; nf = G['nf']; maps = {}
    for k in (1, 2, 3):
        t = math.radians(90 * k); c, s = round(math.cos(t)), round(math.sin(t))
        R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])
        d = np.linalg.norm((co @ R.T)[:, None, :] - co[None, :, :], axis=2)
        j = d.argmin(1); maps[k] = (j, d[np.arange(len(co)), j] < tol)
    key = collections.defaultdict(list)
    for f, vs in enumerate(polys):
        key[tuple(sorted(vs))].append(f)
    par = list(range(nf))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    pairs = []
    for f, vs in enumerate(polys):
        for k in (1, 2, 3):
            j, ok = maps[k]
            if not all(ok[v] for v in vs):
                continue
            iv = [int(j[v]) for v in vs]
            for g in key.get(tuple(sorted(iv)), []):
                gv = polys[g]; n = len(gv)
                if len(set(iv)) != n or set(gv) != set(iv):
                    continue
                cm = [gv.index(x) for x in iv]
                if all((cm[(i + 1) % n] - cm[i]) % n == 1 for i in range(n)):      # same winding
                    pairs.append((f, g, k, cm))
                    if g != f:
                        par[find(f)] = find(g)
                    break
    return [find(f) for f in range(nf)], pairs


def propagate(G, P2, pairs, orb):
    """copy UV from placed faces to their orbit mates through the corner map"""
    full = dict(P2)
    for f, g, k, cm in pairs:
        if f in P2 and g != f and g not in P2:
            Pg = np.empty_like(P2[f])
            for i, j in enumerate(cm):
                Pg[j] = P2[f][i]
            full[g] = Pg
    return full
