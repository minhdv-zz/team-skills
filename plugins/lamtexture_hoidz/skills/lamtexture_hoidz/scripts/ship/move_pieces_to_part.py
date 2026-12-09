"""blender -b --python move_ring.py -- <in.fbx> <out.fbx> <labels.png> <piece_id> <src_part> <dst_part>
Move the UV islands of <src_part> whose UV centre lies inside piece <piece_id> of the label image to <dst_part>. Export a NEW split FBX."""
import bpy, bmesh, sys
fin, fout, lab_png, pid_s, sname, dname = sys.argv[sys.argv.index('--') + 1:][:6]; PIDS = {int(x) for x in pid_s.split(',')}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fin)
img = bpy.data.images.load(lab_png); W, H = img.size; px = list(img.pixels)   # RGBA floats, row 0 = bottom
def label_at(x, y):                                  # x,y atlas px with y from top
    xi = min(max(int(x), 0), W - 1); yi = min(max(int(H - 1 - y), 0), H - 1); i = (yi * W + xi) * 4
    return round(px[i] * 255) + 256 * round(px[i + 1] * 255)
src = bpy.data.objects[sname]; dst = bpy.data.objects[dname]
bm = bmesh.new(); bm.from_mesh(src.data); uvl = bm.loops.layers.uv.active; N = 2048
fac = list(bm.faces); par = list(range(len(fac)))
def find(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
em = {}
for i, f in enumerate(fac):
    for k in range(len(f.loops)):
        a = f.loops[k][uvl].uv; b = f.loops[(k + 1) % len(f.loops)][uvl].uv
        e = frozenset(((round(a.x * N, 1), round(a.y * N, 1)), (round(b.x * N, 1), round(b.y * N, 1))))
        if e in em: par[find(i)] = find(em[e])
        else: em[e] = i
isl = {}
for i in range(len(fac)): isl.setdefault(find(i), []).append(i)
sel = []
for ids in isl.values():
    us = [l[uvl].uv.x * N for i in ids for l in fac[i].loops]; vs = [(1 - l[uvl].uv.y) * N for i in ids for l in fac[i].loops]
    cx, cy = sum(us) / len(us), sum(vs) / len(vs)
    if label_at(cx, cy) in PIDS:
        mw = src.matrix_world; co = [mw @ v.co for i in ids for v in fac[i].verts]
        print('ISLAND faces', len(ids), 'uv centre', round(cx), round(cy), 'world bbox', [round(min(c[k] for c in co), 3) for k in range(3)], [round(max(c[k] for c in co), 3) for k in range(3)])
        sel += [fac[i].index for i in ids]
before = {o.name: len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}
print('SELECTED faces', len(sel), 'BEFORE', before)
if sel:
    names = {o.name for o in bpy.data.objects}
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = src; src.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for i in sel: src.data.polygons[i].select = True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    new = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in names][0]
    bpy.ops.object.select_all(action='DESELECT'); new.select_set(True); dst.select_set(True); bpy.context.view_layer.objects.active = dst; bpy.ops.object.join()
after = {o.name: len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}
print('AFTER', after, 'TOTAL', sum(before.values()), sum(after.values()))
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type == 'MESH': o.select_set(True)
bpy.context.view_layer.objects.active = bpy.data.objects[next(iter(after))]
bpy.ops.export_scene.fbx(filepath=fout, use_selection=True, object_types={'MESH'}, apply_unit_scale=True, global_scale=1.0, axis_forward='-Z', axis_up='Y',
                         mesh_smooth_type='FACE', add_leaf_bones=False, bake_anim=False, path_mode='COPY', embed_textures=False)
print('EXPORTED', fout)
