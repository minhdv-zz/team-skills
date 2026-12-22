"""Run INSIDE Blender (MCP execute_blender_code). Splits meshes into one object per class and exports an FBX.
Needs the islands JSON from blender_island_dump.py. Does NOT save the .blend and removes its temp collection.

EDIT: CLASSIFIERS (function per source object returning a class name), PREFIX, OUT_FBX.
Result keeps the original material and UV; vertices are baked to WORLD space; objects have identity transforms.
Export axis: forward -Z, up Y, scale 1 (matches how the TextureCraft project here was fed).
Sanity check printed in `result`: faces_new must equal faces_src.
"""
import bpy, bmesh, json

ISLANDS = "/tmp/islands.json"
OUT_FBX = "/abs/path/Out/Name_split.fbx"      # NEW file, never the one the project uses
KEEP_TEMP = False

def tower(i):   # EXAMPLE rules from the gate tower (z up; see references/region-split-workflow.md). Replace for a new asset.
    c = [(i['mx'][k] + i['mn'][k]) / 2 for k in range(3)]
    s = [i['mx'][k] - i['mn'][k] for k in range(3)]
    n, z = i['n'], c[2]
    if n in (24, 28) and abs(c[1]) < 14.5 and 15 < z < 19.5: return "Iron"
    if z < 7: return "Stone"
    if z <= 14.5:
        if abs(c[1]) > 32: return "Lamp" if (n == 8 and s[0] > 2) else "Iron"
        if n == 25: return "Stone"
        if n == 4 and max(s) > 10: return "Brick"
        if n == 14: return "Banner"
        if n == 40: return "Gold"
        return "Wood"
    if z <= 26:
        if min(s) < 0.3 and n in (6, 13) and 17 < z < 24: return "Glass"
        return "Wood"
    if z < 30: return "Roof"
    return "Gold"

def gate(i):
    n, s = i['n'], [i['mx'][k] - i['mn'][k] for k in range(3)]
    if n == 39 or (n in (1, 3, 5) and s[1] > 6): return "Wood"
    if n in (10, 11, 15) and max(s) < 1.1: return "Stud"
    return "Iron"

# source object -> (classifier, new object prefix). A classifier of None keeps the whole object as one part.
PLAN = {"Tower.001": (tower, "Tower"), "Gate_001": (gate, "Gate_001"), "Gate_002": (gate, "Gate_002"),
        "Flag_001": (None, "Flag_Cloth_1"), "Flag_002": (None, "Flag_Cloth_2")}

isl = json.load(open(ISLANDS))
col = bpy.data.collections.new("TC_Split"); bpy.context.scene.collection.children.link(col)

def build(src, faces, name):
    me = src.data.copy(); me.name = name + "_mesh"; me.transform(src.matrix_world)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    keep = set(faces)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob)
    return ob

summary = {}
for src_name, (fn, prefix) in PLAN.items():
    src = bpy.data.objects[src_name]
    if fn is None:
        ob = build(src, list(range(len(src.data.polygons))), prefix); summary[ob.name] = len(ob.data.polygons); continue
    groups = {}
    for i in isl[src_name]: groups.setdefault(fn(i), []).extend(i["f"])
    for cls, faces in groups.items():
        ob = build(src, faces, f"{prefix}_{cls}"); summary[ob.name] = len(ob.data.polygons)

src_faces = sum(len(bpy.data.objects[n].data.polygons) for n in PLAN)
mats = {o.name: [s.material.name for s in o.material_slots] for o in col.objects}
bpy.ops.object.select_all(action='DESELECT')
for o in col.objects: o.select_set(True)
bpy.context.view_layer.objects.active = list(col.objects)[0]
bpy.ops.export_scene.fbx(filepath=OUT_FBX, use_selection=True, object_types={'MESH'}, apply_unit_scale=True,
                         global_scale=1.0, axis_forward='-Z', axis_up='Y', mesh_smooth_type='FACE',
                         add_leaf_bones=False, bake_anim=False, path_mode='COPY', embed_textures=False)
if not KEEP_TEMP:
    for o in list(col.objects):
        me = o.data; bpy.data.objects.remove(o, do_unlink=True)
        if me.users == 0: bpy.data.meshes.remove(me)
    bpy.data.collections.remove(col)
result = {"objects": summary, "faces_new": sum(summary.values()), "faces_src": src_faces, "materials": mats, "fbx": OUT_FBX}
