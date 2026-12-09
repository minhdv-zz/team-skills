"""Run INSIDE Blender (MCP execute_blender_code, or `blender -b file.blend -P this.py`).
Dumps loose-island stats of mesh objects to JSON (world space). Read-only: changes nothing.

Edit OBJECTS and OUT. Then (outside Blender):  python3 -I blender_island_dump.py --summary islands.json
(--summary mode runs without bpy and prints a grouped table: face count, size, count, z-range.)
Per island: f = face indices, n = face count, mn/mx = world bbox, area, nrm = area-weighted normal, uv = mean UV.
"""
import json, sys

OBJECTS = ["Tower.001", "Gate_001", "Gate_002", "Flag_001", "Flag_002"]
OUT = "/tmp/islands.json"

def dump():
    import bpy, bmesh
    from mathutils import Vector
    data = {}
    for name in OBJECTS:
        o = bpy.data.objects[name]; mw = o.matrix_world
        bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
        uvl = bm.loops.layers.uv.active
        seen, islands = set(), []
        for f in bm.faces:
            if f.index in seen: continue
            stack, fs = [f], [f]; seen.add(f.index)
            while stack:
                c = stack.pop()
                for e in c.edges:
                    for l in e.link_faces:
                        if l.index not in seen:
                            seen.add(l.index); stack.append(l); fs.append(l)
            pts = [mw @ v.co for ff in fs for v in ff.verts]
            nrm = Vector((0, 0, 0))
            for ff in fs: nrm += ff.normal * ff.calc_area()
            nrm = (mw.to_3x3() @ nrm).normalized() if nrm.length else nrm
            uvs = [l[uvl].uv for ff in fs for l in ff.loops] if uvl else []
            islands.append(dict(
                f=[ff.index for ff in fs], n=len(fs),
                mn=[min(p[i] for p in pts) for i in range(3)],
                mx=[max(p[i] for p in pts) for i in range(3)],
                area=sum(ff.calc_area() for ff in fs), nrm=list(nrm),
                uv=[sum(u[0] for u in uvs) / len(uvs), sum(u[1] for u in uvs) / len(uvs)] if uvs else None))
        data[name] = islands
        bm.free()
    json.dump(data, open(OUT, "w"))
    return {k: len(v) for k, v in data.items()}

def summary(path, obj=None):
    import collections
    d = json.load(open(path))
    for name, isl in d.items():
        if obj and name != obj: continue
        g = collections.defaultdict(list)
        for i in isl:
            s = tuple(round(i["mx"][k] - i["mn"][k]) for k in range(3))
            g[(i["n"], s)].append(i)
        print(f"== {name}: {len(isl)} islands")
        for (n, s), L in sorted(g.items(), key=lambda kv: -len(kv[1])):
            z = [(i["mn"][2] + i["mx"][2]) / 2 for i in L]
            print(f"faces={n:4d} size={s} count={len(L):3d} zc=[{min(z):.1f},{max(z):.1f}]")

if __name__ == "__main__":
    if "--summary" in sys.argv:
        summary(sys.argv[sys.argv.index("--summary") + 1])
    else:
        try:
            print(dump())
        except ImportError:
            print(__doc__)
else:
    try:
        import bpy  # inside Blender via exec: run the dump
        result = {"dumped": dump()}
    except ImportError:
        pass
