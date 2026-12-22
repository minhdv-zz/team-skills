"""Move small islands from one part (object) to another and export a NEW split FBX; UV, vertex positions and material are untouched.
  <blender> -b --python move_parts.py -- <in.fbx> <out.fbx> <src_obj> <dst_obj> <faces> <size_min> <size_max> <z_min> <z_max>
Island selector = exact face count AND all three world bbox sizes in [size_min,size_max] AND bbox-centre z in [z_min,z_max]
(e.g. studs on the tower beams: Tower_Wood -> Tower_Iron, 24 5 .4 .6 18.5 19.3 -> 16 islands, 384 faces).
Prints per-object (faces, verts, sum of positions, sum of UV) before/after: totals of src+dst must be identical.
Export = axis_forward -Z, axis_up Y, scale 1 (same as the original pipeline). Then: texturecraft-cli run <copy> file.reimportMesh."""
import bpy, bmesh, sys
a = sys.argv[sys.argv.index('--') + 1:]
fin, fout, sname, dname = a[:4]; nf = int(a[4]); smin, smax, zmin, zmax = map(float, a[5:9])
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fin)
def snap():
    d = {}
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        me = o.data; uv = me.uv_layers.active.data
        d[o.name] = (len(me.polygons), len(me.vertices), round(sum(v.co.x + 2 * v.co.y + 3 * v.co.z for v in me.vertices), 2), round(sum(l.uv[0] + 2 * l.uv[1] for l in uv), 2))
    return d
before = snap(); src = bpy.data.objects[sname]; dst = bpy.data.objects[dname]; mw = src.matrix_world
bm = bmesh.new(); bm.from_mesh(src.data); bm.faces.ensure_lookup_table(); seen = set(); sel = []; isl = 0
for f in bm.faces:
    if f.index in seen: continue
    st = [f]; fs = [f]; seen.add(f.index)
    while st:
        c = st.pop()
        for e in c.edges:
            for l in e.link_faces:
                if l.index not in seen: seen.add(l.index); st.append(l); fs.append(l)
    pts = [mw @ v.co for ff in fs for v in ff.verts]
    size = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]; zc = (max(p[2] for p in pts) + min(p[2] for p in pts)) / 2
    if len(fs) == nf and all(smin <= s <= smax for s in size) and zmin < zc < zmax: sel.extend(ff.index for ff in fs); isl += 1
print('SELECTED islands', isl, 'faces', len(sel)); bm.free()
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = src; src.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
for i in sel: src.data.polygons[i].select = True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
new = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in before][0]
bpy.ops.object.select_all(action='DESELECT'); new.select_set(True); dst.select_set(True); bpy.context.view_layer.objects.active = dst; bpy.ops.object.join()
after = snap(); print(sname, before[sname], '->', after[sname]); print(dname, before[dname], '->', after[dname])
print('TOTAL faces', sum(v[0] for v in before.values()), sum(v[0] for v in after.values()))
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type == 'MESH': o.select_set(True)
bpy.context.view_layer.objects.active = dst
bpy.ops.export_scene.fbx(filepath=fout, use_selection=True, object_types={'MESH'}, apply_unit_scale=True, global_scale=1.0, axis_forward='-Z', axis_up='Y',
                         mesh_smooth_type='FACE', add_leaf_bones=False, bake_anim=False, path_mode='COPY', embed_textures=False)
print('EXPORTED', fout)
