import bpy,sys,json
src,dst,mapf=sys.argv[sys.argv.index('--')+1:sys.argv.index('--')+4]
mp=json.load(open(mapf))   # new name -> old name
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=src)
objs={o.name:o for o in bpy.data.objects if o.type=='MESH'}
for o in objs.values(): o.name='TMP_'+o.name; o.data.name='TMPD_'+o.data.name
for n,o in list(objs.items()):
    o.name=mp[n]; o.data.name=mp[n]
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type=='MESH': o.select_set(True)
bpy.ops.export_scene.fbx(filepath=dst,use_selection=True,object_types={'MESH'},axis_forward='-Z',axis_up='Y',bake_space_transform=False)
print('DONE',len(objs))
