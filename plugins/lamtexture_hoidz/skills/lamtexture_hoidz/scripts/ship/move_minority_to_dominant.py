"""For every UV island that holds faces of more than one part (class), move the minority faces into the dominant part
(dominant = larger UV area) and export a NEW split FBX. UV, vertex positions and material are untouched; only the part
(class) assignment changes, so geometryMask-based layers (edge light, tone map...) stop treating half a piece differently.
  blender -b --python move_minority_to_dominant.py -- <in.fbx> <out.fbx>
Prints per-part face counts before/after (TOTAL must be equal). Then: texturecraft-cli run <copy> file.reimportMesh (9.2)."""
import bpy, bmesh, sys
fin, fout = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fin)
N = 2048; faces = []                         # (obj name, face index, uv area, uv edge keys)
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    bm = bmesh.new(); bm.from_mesh(o.data); uvl = bm.loops.layers.uv.active
    for f in bm.faces:
        pts = [(round(l[uvl].uv.x * N, 1), round(l[uvl].uv.y * N, 1)) for l in f.loops]
        ar = 0.5 * abs(sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))))
        faces.append((o.name, f.index, ar, [frozenset((pts[i], pts[(i + 1) % len(pts)])) for i in range(len(pts))]))
par = list(range(len(faces)))
def find(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
em = {}
for i, f in enumerate(faces):
    for e in f[3]:
        if e in em: par[find(i)] = find(em[e])
        else: em[e] = i
isl = {}
for i in range(len(faces)): isl.setdefault(find(i), []).append(i)
moves = {}                                   # (src, dst) -> [face idx]
for ids in isl.values():
    ca = {}
    for i in ids: ca[faces[i][0]] = ca.get(faces[i][0], 0) + faces[i][2]
    if len(ca) < 2: continue
    dom = max(ca, key=ca.get)
    for i in ids:
        if faces[i][0] != dom: moves.setdefault((faces[i][0], dom), []).append(faces[i][1])
before = {o.name: len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}
print('MOVES', {k: len(v) for k, v in moves.items()})
for (sname, dname), sel in moves.items():
    src = bpy.data.objects[sname]; dst = bpy.data.objects[dname]; names = {o.name for o in bpy.data.objects}
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = src; src.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for i in sel: src.data.polygons[i].select = True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    new = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in names][0]
    bpy.ops.object.select_all(action='DESELECT'); new.select_set(True); dst.select_set(True); bpy.context.view_layer.objects.active = dst; bpy.ops.object.join()
after = {o.name: len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}
print('FACES', before, '->', after, 'TOTAL', sum(before.values()), sum(after.values()))
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type == 'MESH': o.select_set(True)
bpy.context.view_layer.objects.active = bpy.data.objects[next(iter(after))]
bpy.ops.export_scene.fbx(filepath=fout, use_selection=True, object_types={'MESH'}, apply_unit_scale=True, global_scale=1.0, axis_forward='-Z', axis_up='Y',
                         mesh_smooth_type='FACE', add_leaf_bones=False, bake_anim=False, path_mode='COPY', embed_textures=False)
print('EXPORTED', fout)
