"""Compare two FBX: for each new object print which old parts its faces came from (centroid match, |M = x-mirror), unmatched faces, UV differences. Usage: blender -b --python match_faces.py -- old.fbx new.fbx"""
import bpy,sys,json
from mathutils import kdtree
def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f)
    out=[]
    for o in bpy.data.objects:
        if o.type!='MESH':continue
        me=o.data;uv=me.uv_layers.active.data;mw=o.matrix_world
        for p in me.polygons:
            c=sum((mw@me.vertices[i].co for i in p.vertices),mathutils.Vector())/len(p.vertices)
            u=[uv[l].uv for l in p.loop_indices]
            out.append((o.name,tuple(c),(sum(x[0] for x in u)/len(u),sum(x[1] for x in u)/len(u)),p.material_index,[m.name for m in me.materials]))
    return out
import mathutils
a=sys.argv[sys.argv.index('--')+1:]
old=load(a[0]);new=load(a[1])
kd=kdtree.KDTree(len(old))
for i,f in enumerate(old):kd.insert(f[1],i)
kd.balance()
res={}
from collections import Counter,defaultdict
mp=defaultdict(Counter);uvbad=Counter();unm=Counter()
for nm,c,uvc,mi,mats in new:
    best=None
    for mir in (0,1):
        cc=(-c[0],c[1],c[2]) if mir else c
        co,i,d=kd.find(cc)
        if d<2e-3 and (best is None or d<best[2]):best=(mir,i,d)
    if best is None:unm[nm]+=1;continue
    mir,i,d=best;o=old[i]
    mp[nm][o[0]+('|M' if mir else '')]+=1
    if mir==0 and (abs(o[2][0]-uvc[0])>1e-3 or abs(o[2][1]-uvc[1])>1e-3):uvbad[nm]+=1
print('FACES old',len(old),'new',len(new))
for k in sorted(mp):print(k,dict(mp[k]))
print('UNMATCHED',dict(unm));print('UV differs (non-mirror)',dict(uvbad))
matched_old=set()
