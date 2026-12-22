"""Re-split a merged FBX into the old parts by face-centroid position (nearest old face, x-mirror allowed; use when the user re-unwrapped UVs so UV keys no longer match). New UVs and custom normals are kept (faces are deleted from copies of the source object instead of rebuilt with from_pydata, which loses split normals). UVWRAP=1 shifts u>1 by -1. (+nearest position among equal keys).
blender -b --python resplit_pos.py -- old_parts.fbx new_merged.fbx out.fbx"""
import bpy,sys,collections,os
import numpy as np
fo,fn,fout=sys.argv[sys.argv.index('--')+1:][:3]
def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f)
def faces(o):
    me=o.data;mw=o.matrix_world;r=[]
    for p in me.polygons:
        r.append((None,np.array(mw@p.center)))
    return r
from mathutils import kdtree
load(fo)
oldc=[];oldn=[];oldcount=collections.Counter()
for o in bpy.data.objects:
    if o.type!='MESH':continue
    for k,c in faces(o):oldc.append(c);oldn.append(o.name);oldcount[o.name]+=1
kd=kdtree.KDTree(len(oldc))
for i,c in enumerate(oldc):kd.insert(c.tolist(),i)
kd.balance()
THRESH=float(os.environ.get('THRESH','0'))   # >0: faces farther than THRESH from every old face keep their source object name (no guessing for new geometry)
CUR=[None]
def nearest(c):
    a=kd.find(c.tolist());m=kd.find((c*np.array([-1,1,1])).tolist())
    d=min(a[2],m[2])
    if THRESH>0 and d>THRESH:return CUR[0]
    return oldn[a[1]] if a[2]<=m[2]+1e-6 else oldn[m[1]]
load(fn)
assign={};miss=0
for o in bpy.data.objects:
    if o.type!='MESH':continue
    o.data=o.data.copy()
    CUR[0]=o.name
    names=[nearest(c) for k,c in faces(o)]
    assign[o.name]=names
print('MISSING',miss)
newcount=collections.Counter()
for on,names in assign.items():
    for n in names:newcount[n]+=1
for part in sorted(set(oldcount)|set(newcount),key=str):
    if oldcount[part]!=newcount[part]:print('COUNTDIFF',part,oldcount[part],newcount[part])
import bmesh
for on in list(assign):          # rename sources first: a part named like its source ('body.001') would get a '.002' suffix
    bpy.data.objects[on].name='__src__'+on
assign={'__src__'+k:v for k,v in assign.items()}
for on,names in assign.items():
    src=bpy.data.objects[on]
    for part in sorted(set(n for n in names if n)):
        keep=set(i for i,n in enumerate(names) if n==part)
        ob=src.copy();ob.data=src.data.copy();ob.name=part;ob.data.name=part
        bpy.context.scene.collection.objects.link(ob)
        bm=bmesh.new();bm.from_mesh(ob.data);bm.faces.ensure_lookup_table()
        dele=[f for f in bm.faces if f.index not in keep]
        bmesh.ops.delete(bm,geom=dele,context='FACES')
        bm.to_mesh(ob.data);bm.free()
        cn=src.data.corner_normals   # freeze the source shading on the kept corners (cutting faces would otherwise change smooth/hard edges at part borders)
        nl=[tuple(cn[l].vector) for i,p in enumerate(src.data.polygons) if i in keep for l in p.loop_indices]
        ob.data.normals_split_custom_set(nl)
        if os.environ.get('UVWRAP'):
            uvl=ob.data.uv_layers.active.data
            for l in uvl:
                if l.uv[0]>1.0:l.uv=(l.uv[0]-1.0,l.uv[1])
for o in list(bpy.data.objects):
    if o.name in assign:bpy.data.objects.remove(o)
print('OBJS',len([o for o in bpy.data.objects if o.type=='MESH']),'FACES',sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH'))
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type=='MESH':o.select_set(True)
bpy.ops.export_scene.fbx(filepath=fout,use_selection=True,object_types={'MESH'},apply_unit_scale=True,global_scale=1.0,axis_forward='-Z',axis_up='Y',mesh_smooth_type=os.environ.get('SMOOTHTYPE','FACE'),add_leaf_bones=False,bake_anim=False,path_mode='COPY',embed_textures=False)
print('EXPORTED')
