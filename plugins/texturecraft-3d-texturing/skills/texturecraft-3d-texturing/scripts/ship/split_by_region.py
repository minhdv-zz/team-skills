"""Separate faces by world region (|x|,y,z box) into a new object, export FBX (axis -Z/Y up). Edit the tuple list. Usage: blender -b --python split_by_region.py -- in.fbx out.fbx"""
import bpy,sys,mathutils
fin,fout=sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fin)
tot0=sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH')
for src_name,new,ya in (('base.007','Mast_Steel_007',0.0),('base.009','Mast_Steel_009',-1.64)):
    src=bpy.data.objects[src_name];src.data=src.data.copy();me=src.data;mw=src.matrix_world
    sel=[]
    for p in me.polygons:
        c=mw@p.center
        if abs(c.x)<0.3 and abs(c.y-ya)<0.3 and 1.4<c.z<2.1:sel.append(p.index)
    print(new,'faces',len(sel))
    bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=src;src.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='DESELECT');bpy.ops.object.mode_set(mode='OBJECT')
    for i in sel:me.polygons[i].select=True
    before={o.name for o in bpy.data.objects}
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.separate(type='SELECTED');bpy.ops.object.mode_set(mode='OBJECT')
    n=[o for o in bpy.data.objects if o.name not in before][0];n.name=new;n.data.name=new
tot1=sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH');print('TOTAL',tot0,tot1)
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type=='MESH':o.select_set(True)
bpy.ops.export_scene.fbx(filepath=fout,use_selection=True,object_types={'MESH'},apply_unit_scale=True,global_scale=1.0,axis_forward='-Z',axis_up='Y',mesh_smooth_type='FACE',add_leaf_bones=False,bake_anim=False,path_mode='COPY',embed_textures=False)
print('EXPORTED')
