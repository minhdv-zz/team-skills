"""Find concave n-gons and triangulate ONLY those (reference section 21, SKILL.md rule 43). Coconut Post, 2026-12; Blender 5.3.

Why: an importer that fans an n-gon from vertex 0 (TextureCraft did) fills in the notch of a concave polygon. Blender's own
loop triangles use ear clipping, so a Blender-only exact overlap test shows 0 while the texture app reported 1.9% overlap.
Run in Blender (Object Mode):
    exec(open('<skill>/references/concave_faces.py').read())
    bad = concave_report()                  # {object name: [face index, ...]}, read-only
    triangulate_concave(bad)               # bmesh ear clip on those faces only; checks tris and UV corners unchanged
"""
import bpy, bmesh, numpy as np
from mathutils import Vector as V


def is_concave(m, p, tol=1e-6):
    n = len(p.vertices)
    if n < 4:
        return False
    vs = [m.vertices[i].co.copy() for i in p.vertices]; nr = V(p.normal); t = (vs[1] - vs[0]).normalized(); bn = nr.cross(t)
    P = np.array([[(v - vs[0]).dot(t), (v - vs[0]).dot(bn)] for v in vs]); cr = []
    for i in range(n):
        a, c, d = P[i - 1], P[i], P[(i + 1) % n]
        cr.append((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0]))
    cr = np.array(cr)
    return bool((cr < -tol * (np.abs(cr).max() + 1e-12)).any())   # a reflex corner (sign opposite to the polygon winding)


def concave_report(objs=None):
    out = {}
    for o in (objs or [o for o in bpy.data.objects if o.type == 'MESH']):
        bad = [p.index for p in o.data.polygons if is_concave(o.data, p)]
        if bad:
            out[o.name] = bad
    return out


def _uv_corners(m):
    L = m.uv_layers.active.data
    return sorted((l.vertex_index, round(L[l.index].uv[0], 6), round(L[l.index].uv[1], 6)) for l in m.loops)


def triangulate_concave(report):
    """Returns (faces triangulated, tris before, tris after, uv corners unchanged). The caller saves under a NEW name."""
    nf = 0; tb = ta = 0; ok = True
    for name, bad in report.items():
        m = bpy.data.objects[name].data; before = set(_uv_corners(m)); tb += sum(len(p.vertices) - 2 for p in m.polygons)
        bm = bmesh.new(); bm.from_mesh(m); bm.faces.ensure_lookup_table()
        bmesh.ops.triangulate(bm, faces=[bm.faces[i] for i in bad], quad_method='BEAUTY', ngon_method='EAR_CLIP')
        bm.to_mesh(m); bm.free(); m.update(); nf += len(bad)
        ok &= set(_uv_corners(m)) == before; ta += sum(len(p.vertices) - 2 for p in m.polygons)
    return nf, tb, ta, ok
