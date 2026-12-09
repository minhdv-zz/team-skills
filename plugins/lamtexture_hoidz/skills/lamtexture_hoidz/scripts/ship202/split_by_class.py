import bpy, sys, json, bmesh
a=sys.argv[sys.argv.index('--')+1:]
fbx,isl,cl,fout=a[:4]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
I=json.load(open(isl)); C=json.load(open(cl))
src=[o for o in bpy.data.objects if o.type=='MESH']
mat=bpy.data.materials.new('M_ship_202')
bycls={}
total=0
for o in src:
    me=o.data
    # world-space vertices, identity transform
    me.transform(o.matrix_world); o.parent=None; o.matrix_world.identity()
    me.materials.clear(); me.materials.append(mat)
    cm={}
    for i in I[o.name]:
        k=C[o.name][str(i['id'])]
        for fi in i['faces']: cm[fi]=k
    total+=len(me.polygons)
    for k in sorted(set(cm.values())):
        bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        dele=[f for f in bm.faces if cm[f.index]!=k]
        bmesh.ops.delete(bm,geom=dele,context='FACES')
        bm.verts.ensure_lookup_table()
        loose=[v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm,geom=loose,context='VERTS')
        nm=bpy.data.meshes.new(k+'_'+o.name); bm.to_mesh(nm); bm.free()
        nm.materials.append(mat)
        no=bpy.data.objects.new(k+'.'+o.name,nm); bpy.context.scene.collection.objects.link(no)
        bycls.setdefault(k,[]).append(no)
for o in src: bpy.data.objects.remove(o,do_unlink=True)
final=[]
for k,objs in bycls.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1: bpy.ops.object.join()
    ob=bpy.context.view_layer.objects.active; ob.name=k; ob.data.name=k
    final.append(ob)
bpy.ops.object.select_all(action='DESELECT')
for o in final: o.select_set(True)
print('FACES total',total,'new',sum(len(o.data.polygons) for o in final),{o.name:len(o.data.polygons) for o in final})
bpy.ops.export_scene.fbx(filepath=fout,use_selection=True,object_types={'MESH'},apply_unit_scale=True,global_scale=1.0,axis_forward='-Z',axis_up='Y',mesh_smooth_type='FACE',add_leaf_bones=False,bake_anim=False,path_mode='COPY',embed_textures=False)
print('EXPORTED',fout)
