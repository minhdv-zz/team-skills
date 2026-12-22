"""Re-split a merged FBX into the old parts by face-centroid position (nearest old face, x-mirror allowed; use when the user re-unwrapped UVs so UV keys no longer match). New UVs are kept. UVWRAP=1 shifts u>1 by -1. (+nearest position among equal keys).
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
def nearest(c):
    a=kd.find(c.tolist());m=kd.find((c*np.array([-1,1,1])).tolist())
    return oldn[a[1]] if a[2]<=m[2]+1e-6 else oldn[m[1]]
load(fn)
assign={};miss=0
for o in bpy.data.objects:
    if o.type!='MESH':continue
    o.data=o.data.copy()
    names=[nearest(c) for k,c in faces(o)]
    assign[o.name]=names
print('MISSING',miss)
newcount=collections.Counter()
for on,names in assign.items():
    for n in names:newcount[n]+=1
for part in sorted(set(oldcount)|set(newcount),key=str):
    if oldcount[part]!=newcount[part]:print('COUNTDIFF',part,oldcount[part],newcount[part])
mat=None
for on,names in assign.items():
    src=bpy.data.objects[on];me=src.data;mw=src.matrix_world;uvl=me.uv_layers.active.data
    mat=me.materials[0]
    for part in sorted(set(n for n in names if n)):
        idx=[i for i,n in enumerate(names) if n==part]
        vmap={};verts=[];polys=[];uvs=[];smooth=[]
        for i in idx:
            p=me.polygons[i];pl=[]
            for vi in p.vertices:
                if vi not in vmap:vmap[vi]=len(verts);verts.append(tuple(mw@me.vertices[vi].co))
                pl.append(vmap[vi])
            polys.append(pl);smooth.append(p.use_smooth)
            for l in p.loop_indices:
                uu=tuple(uvl[l].uv)
                if os.environ.get('UVWRAP') and uu[0]>1.0:uu=(uu[0]-1.0,uu[1])
                uvs.append(uu)
        nm=bpy.data.meshes.new(part);nm.from_pydata(verts,[],polys);nm.update()
        u=nm.uv_layers.new(name='UVMap')
        for li,uvv in enumerate(uvs):u.data[li].uv=uvv
        for pi,sm in enumerate(smooth):nm.polygons[pi].use_smooth=sm
        nm.materials.append(mat)
        ob=bpy.data.objects.new(part,nm);bpy.context.scene.collection.objects.link(ob)
for o in list(bpy.data.objects):
    if o.name in assign:bpy.data.objects.remove(o)
print('OBJS',len([o for o in bpy.data.objects if o.type=='MESH']),'FACES',sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH'))
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type=='MESH':o.select_set(True)
bpy.ops.export_scene.fbx(filepath=fout,use_selection=True,object_types={'MESH'},apply_unit_scale=True,global_scale=1.0,axis_forward='-Z',axis_up='Y',mesh_smooth_type='FACE',add_leaf_bones=False,bake_anim=False,path_mode='COPY',embed_textures=False)
print('EXPORTED')
