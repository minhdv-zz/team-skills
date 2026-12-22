import bpy,sys,numpy as np
from mathutils import kdtree
src,out=sys.argv[sys.argv.index('--')+1:][:2]
def faces(f):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.fbx(filepath=f)
    rows=[]
    for o in bpy.data.objects:
        if o.type!='MESH':continue
        me=o.data;mw=o.matrix_world;uv=me.uv_layers.active.data;cn=me.corner_normals
        for p in me.polygons:
            c=np.array(mw@p.center);U=np.array([uv[l].uv for l in p.loop_indices]).mean(0)
            N=np.array([tuple(cn[l].vector) for l in p.loop_indices])
            rows.append((c,U,N,p.use_smooth))
    return rows
A=faces(src);B=faces(out)
kd=kdtree.KDTree(len(A))
for i,r in enumerate(A):kd.insert(r[0].tolist(),i)
kd.balance()
bad=0;worst=0;uvbad=0;smooth=0
for c,U,N,s in B:
    _,i,d=kd.find(c.tolist());a=A[i]
    if d>1e-4:bad+=1;continue
    if np.abs(a[1]-U).max()>1e-5:uvbad+=1
    if a[3]!=s:smooth+=1
    n1=a[2]/np.linalg.norm(a[2],axis=1,keepdims=True);n2=N/np.linalg.norm(N,axis=1,keepdims=True)
    if n1.shape==n2.shape:
        ang=np.degrees(np.arccos(np.clip((n1*n2).sum(1),-1,1)).max());worst=max(worst,ang)
print('CHK faces',len(A),len(B),'nomatch',bad,'uvdiff',uvbad,'smoothflagdiff',smooth,'worst normal diff deg',round(worst,4))
