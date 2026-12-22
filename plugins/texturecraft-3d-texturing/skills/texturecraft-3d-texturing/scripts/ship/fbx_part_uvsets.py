import bpy,sys,json
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=sys.argv[sys.argv.index('--')+1])
R={}
for o in bpy.data.objects:
    if o.type!='MESH': continue
    me=o.data; uv=me.uv_layers.active.data
    us=sorted({(round(l.uv[0],3),round(l.uv[1],3)) for l in uv})
    vs=[o.matrix_world@v.co for v in me.vertices]
    c=[sum(v[i] for v in vs)/len(vs) for i in range(3)]
    R[o.name]=dict(uv=us,c=[c[0],c[2],-c[1]],n=len(me.polygons))   # to TC coords
json.dump(R,open(sys.argv[sys.argv.index('--')+2],'w'))
