"""Re-split parts the user merged: faces of new objects matching old part centroids (incl. mirror) are separated into objects named like the old parts. Edit `want`. Usage: blender -b --python resplit_merged.py -- old.fbx new.fbx out.fbx"""
import bpy,sys,mathutils
from mathutils import kdtree
fo,fn,fout=sys.argv[sys.argv.index('--')+1:][:3]
def cents(o):
    me=o.data;mw=o.matrix_world
    return [sum((mw@me.vertices[i].co for i in p.vertices),mathutils.Vector())/len(p.vertices) for p in me.polygons]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fo)
want={'Hull_Rim':'wooden pirate ship 3d model.005','Wall_Aft':'wooden pirate ship 3d model.025','Stair_Step1':'wooden pirate ship 3d model.026'}
pts={k:cents(bpy.data.objects[k]) for k in want}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fn)
tot0=sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH')
for new,parent in want.items():
    src=bpy.data.objects[parent]
    # make single-user data
    src.data=src.data.copy()
    kd=kdtree.KDTree(len(pts[new])*2)
    for i,c in enumerate(pts[new]):
        kd.insert(c,2*i);kd.insert(mathutils.Vector((-c.x,c.y,c.z)),2*i+1)
    kd.balance()
    cs=cents(src);sel=[i for i,c in enumerate(cs) if kd.find(c)[2]<2e-3]
    print(new,'selected',len(sel),'of',len(cs),'expected',2*len(pts[new]))
    bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=src;src.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='DESELECT');bpy.ops.object.mode_set(mode='OBJECT')
    for i in sel:src.data.polygons[i].select=True
    before={o.name for o in bpy.data.objects}
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.separate(type='SELECTED');bpy.ops.object.mode_set(mode='OBJECT')
    n=[o for o in bpy.data.objects if o.name not in before][0];n.name=new;n.data.name=new
tot1=sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH');print('TOTAL',tot0,tot1)
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type=='MESH':o.select_set(True)
bpy.ops.export_scene.fbx(filepath=fout,use_selection=True,object_types={'MESH'},apply_unit_scale=True,global_scale=1.0,axis_forward='-Z',axis_up='Y',mesh_smooth_type='FACE',add_leaf_bones=False,bake_anim=False,path_mode='COPY',embed_textures=False)
print('EXPORTED')
