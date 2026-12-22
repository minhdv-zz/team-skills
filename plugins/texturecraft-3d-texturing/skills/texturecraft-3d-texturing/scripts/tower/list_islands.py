"""List connected islands of chosen parts with face count, world bbox size and centre, smallest first (find studs/bolts/pegs by geometry).
  <blender> -b --python list_islands.py -- <split.fbx> Tower_Wood Tower_Iron ...   (filter output with grep -E '^==|^\\(')"""
import bpy, bmesh, sys
a = sys.argv[sys.argv.index('--') + 1:]; fbx, names = a[0], a[1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx)
for name in names:
    o = bpy.data.objects[name]; mw = o.matrix_world; bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); seen = set(); rows = []
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; fs = [f]; seen.add(f.index)
        while st:
            c = st.pop()
            for e in c.edges:
                for l in e.link_faces:
                    if l.index not in seen: seen.add(l.index); st.append(l); fs.append(l)
        pts = [mw @ v.co for ff in fs for v in ff.verts]; mn = [min(p[i] for p in pts) for i in range(3)]; mx = [max(p[i] for p in pts) for i in range(3)]
        rows.append((len(fs), [round(mx[i] - mn[i], 2) for i in range(3)], [round((mn[i] + mx[i]) / 2, 1) for i in range(3)]))
    rows.sort(key=lambda r: (r[0], max(r[1]))); print('==', name, 'islands', len(rows))
    for r in rows: print(r)
