"""Run: blender -b --python blender_island_values.py -- in.fbx out.json [SEED] [PART,PART,...]
One random value in [-1,1] per connected face island of each listed part (default: all). Output: {"islands":[{"part","v","polys":[[(u,v),...]]}]}.
Use raster_uv_values.py to turn it into a UV PNG; blend Soft light 18-25%. Do not use on parts with UV overlap unless the same value on every copy is intended."""
import bpy, bmesh, sys, json, random
a = sys.argv[sys.argv.index("--") + 1:]
src, out = a[0], a[1]
seed = int(a[2]) if len(a) > 2 else 42
want = set(a[3].split(",")) if len(a) > 3 else None
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=src)
rng = random.Random(seed); res = []
for o in bpy.data.objects:
    if o.type != 'MESH' or (want and o.name not in want): continue
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); uvl = bm.loops.layers.uv.active; seen = set()
    for f in bm.faces:
        if f.index in seen: continue
        st, cur = [f], []; seen.add(f.index)
        while st:
            x = st.pop(); cur.append(x)
            for e in x.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); st.append(h)
        res.append({"part": o.name, "v": rng.uniform(-1, 1), "polys": [[(l[uvl].uv.x, l[uvl].uv.y) for l in x.loops] for x in cur]})
json.dump({"islands": res}, open(out, "w")); print("islands", len(res))
