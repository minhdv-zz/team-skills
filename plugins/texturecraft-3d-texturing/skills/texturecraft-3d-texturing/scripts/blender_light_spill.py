"""Run: blender -b --python blender_light_spill.py -- in.fbx out.json EMITTER_PART RECEIVER_PARTS(comma) RADIUS
Per-vertex spill intensity on receiver parts from the face centres of the emitter part: (1-d/R)^2 * (0.25 + 0.75*facing).
Output {"faces":[{"part","uv":[(u,v)...],"v":[..]}]}; rasterise with raster_uv_values.py (gain 2.2-3.5), Screen layer masked to the receiver parts.
Receivers must not have overlapping UVs (SKILL.md rule 12)."""
import bpy, sys, json
src, out, emitter, receivers, radius = sys.argv[-5], sys.argv[-4], sys.argv[-3], set(sys.argv[-2].split(",")), float(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=src)
objs = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
em = [objs[emitter].matrix_world @ p.center for p in objs[emitter].data.polygons]
res = []
for name in receivers:
    o = objs[name]; me = o.data; uv = me.uv_layers.active.data; M = o.matrix_world; N = M.to_3x3()
    for p in me.polygons:
        nrm = (N @ p.normal).normalized(); vals = []; puv = []
        for li, vi in zip(p.loop_indices, p.vertices):
            wp = M @ me.vertices[vi].co; best = 0.0
            for pos in em:
                d = wp - pos; dist = d.length
                if dist >= radius: continue
                best = max(best, (1 - dist / radius) ** 2 * (max(0.0, nrm.dot((-d).normalized())) * 0.75 + 0.25))
            vals.append(round(best, 3)); puv.append((uv[li].uv.x, uv[li].uv.y))
        if max(vals) > 0.01: res.append({"part": name, "uv": puv, "v": vals})
json.dump({"faces": res}, open(out, "w")); print("faces", len(res))
