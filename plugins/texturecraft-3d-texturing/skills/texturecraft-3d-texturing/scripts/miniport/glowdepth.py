import bpy,sys,json,math
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=sys.argv[-2])
o=bpy.data.objects['Miniport_glow']; me=o.data; uv=me.uv_layers.active.data; M=o.matrix_world
import bmesh
bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
seen=set(); comps=[]
for f in bm.faces:
    if f.index in seen: continue
    st=[f]; seen.add(f.index); cur=[]
    while st:
        c=st.pop(); cur.append(c.index)
        for e in c.edges:
            for n in e.link_faces:
                if n.index not in seen: seen.add(n.index); st.append(n)
    comps.append(cur)
out=[]
for cur in comps:
    pts=[M@me.vertices[v].co for fi in cur for v in me.polygons[fi].vertices]
    cen=sum(pts,pts[0]*0)/len(pts); R=max((p-cen).length for p in pts) or 1
    for fi in cur:
        p=me.polygons[fi]
        uvs=[(uv[i].uv[0],uv[i].uv[1]) for i in p.loop_indices]
        if len(cur)==1:
            out.append({'mode':'radial','uv':uvs})
        else:
            vals=[]
            for v in p.vertices:
                d=((M@me.vertices[v].co)-cen).length/R
                vals.append(max(0,1-d**1.4))
            out.append({'mode':'vert','uv':uvs,'v':vals})
json.dump(out,open('/tmp/mpw/glowdepth.json','w')); print('FACES',len(out),'COMPS',len(comps))
