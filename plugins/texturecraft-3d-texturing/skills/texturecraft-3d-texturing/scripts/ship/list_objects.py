"""List mesh objects with face count and world bbox. Usage: blender -b --python list_objects.py -- in.fbx"""
import bpy,sys
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=sys.argv[sys.argv.index('--')+1])
from mathutils import Vector
for o in sorted(bpy.data.objects,key=lambda o:o.name):
    if o.type!='MESH':continue
    me=o.data;ws=[o.matrix_world@v.co for v in me.vertices]
    mn=[round(min(w[i] for w in ws),2) for i in range(3)];mx=[round(max(w[i] for w in ws),2) for i in range(3)]
    print('OBJ',o.name,len(me.polygons),mn,mx)
