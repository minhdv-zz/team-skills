"""Re-project a UV-space image onto a NEW UV layout of the same geometry (use when the user re-unwrapped and image layers like window/porthole paint no longer land on their islands).
blender -b --python transfer_uv_image.py -- old.fbx new.fbx in.png out.png part1,part2,...   (parts = names in the NEW fbx; old faces are found by 3D position, x-mirror allowed)
Per new texel: 3D position from the new UV triangle -> barycentric on the matched old face -> old UV -> sample in.png. PANE_ONLY=1 (window parts): only the glass faces (front-facing at minimum depth per connected window) get the transferred image, bars/frame get the corner colour. Texels outside the listed parts' islands get the corner colour of in.png."""
import bpy,sys,numpy as np
from mathutils import kdtree
fo,fn,fin,fout,parts=sys.argv[sys.argv.index('--')+1:][:5];parts=set(parts.split(','))
def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.fbx(filepath=f)
def faces(sel):
    out=[]
    for o in bpy.data.objects:
        if o.type!='MESH' or not sel(o.name):continue
        me=o.data;mw=o.matrix_world;uv=me.uv_layers.active.data
        for p in me.polygons:
            P=np.array([tuple(mw@me.vertices[v].co) for v in p.vertices]);U=np.array([tuple(uv[l].uv) for l in p.loop_indices])
            out.append((P,U))
    return out
load(fo);old=faces(lambda n:True)
load(fn);new=faces(lambda n:n in parts)
print('old faces',len(old),'new faces',len(new))
img=bpy.data.images.load(fin);img.colorspace_settings.name='Non-Color';W,H=img.size;src=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)
kd=kdtree.KDTree(len(old))
for i,(P,U) in enumerate(old):kd.insert(P.mean(0).tolist(),i)
kd.balance()
def bary(p,A,B,C):
    v0=B-A;v1=C-A;v2=p-A
    d00=v0@v0;d01=v0@v1;d11=v1@v1;d20=v2@v0;d21=v2@v1;den=d00*d11-d01*d01
    if abs(den)<1e-14:return None
    v=(d11*d20-d01*d21)/den;w=(d00*d21-d01*d20)/den;return 1-v-w,v,w
def old_uv(p3,mirror,fi):
    P,U=old[fi]
    if mirror:p3=p3*np.array([-1,1,1])
    best=None
    for k in range(1,len(P)-1):
        b=bary(p3,P[0],P[k],P[k+1])
        if b is None:continue
        sc=min(b)
        if best is None or sc>best[0]:best=(sc,b,k)
    if best is None:return U[0]
    _,b,k=best;return b[0]*U[0]+b[1]*U[k]+b[2]*U[k+1]
PANE_ONLY=bool(__import__('os').environ.get('PANE_ONLY'))   # window mode: only front faces at the glass depth keep the sampled image, everything else (bars, frame, sides) gets the corner colour
def pane_set(faces):
    # union-find components by welded vertices, then per component: outward normal = area-weighted mean, glass = front-facing faces at minimum depth
    key=lambda p:tuple(np.round(p,4));par={}
    def f(x):
        while par.setdefault(x,x)!=x:par[x]=par[par[x]];x=par[x]
        return x
    for P,U in faces:
        ks=[key(p) for p in P]
        for k in ks[1:]:par[f(k)]=f(ks[0])
    comp={}
    for i,(P,U) in enumerate(faces):comp.setdefault(f(key(P[0])),[]).append(i)
    keep=set()
    for ids in comp.values():
        nn=[];aa=[]
        for i in ids:
            P=faces[i][0];n=np.cross(P[1]-P[0],P[2]-P[0]);ar=np.linalg.norm(n)/2
            nn.append(n/(np.linalg.norm(n)+1e-12));aa.append(ar)
        N=np.sum([n*a for n,a in zip(nn,aa)],0);N/=np.linalg.norm(N)+1e-12
        front=[i for i,n in zip(ids,nn) if n@N>0.85]
        if not front:continue
        dep={i:faces[i][0].mean(0)@N for i in front};dmin=min(dep.values())
        keep|={i for i in front if dep[i]<=dmin+0.004}
    return keep
pane=pane_set(new) if PANE_ONLY else None
out=np.empty((H,W,4),np.float32);out[:]=src[H-1,0]  # corner colour = frame base colour
cov=0
for fi_new,(P,U) in enumerate(new):
    if PANE_ONLY and fi_new not in pane:continue
    c=P.mean(0);a=kd.find(c.tolist());m=kd.find((c*np.array([-1,1,1])).tolist())
    mirror=m[2]<a[2]-1e-9;fi=(m if mirror else a)[1]
    for k in range(1,len(P)-1):
        T=U[[0,k,k+1]]*W;T[:,1]=(1-U[[0,k,k+1],1])*H
        x0,y0=np.floor(T.min(0)).astype(int)-1;x1,y1=np.ceil(T.max(0)).astype(int)+1
        xs,ys=np.meshgrid(np.arange(max(x0,0),min(x1,W)),np.arange(max(y0,0),min(y1,H)));xs=xs.ravel();ys=ys.ravel()
        if not len(xs):continue
        q=np.stack([xs+.5,ys+.5],1);A,B,C=T
        den=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])
        if abs(den)<1e-9:continue
        l1=((q[:,0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(q[:,1]-A[1]))/den;l2=((B[0]-A[0])*(q[:,1]-A[1])-(q[:,0]-A[0])*(B[1]-A[1]))/den;l0=1-l1-l2
        ok=(l0>=-0.02)&(l1>=-0.02)&(l2>=-0.02)
        for x,y,a0,a1,a2 in zip(xs[ok],ys[ok],l0[ok],l1[ok],l2[ok]):
            p3=a0*P[0]+a1*P[k]+a2*P[k+1];ou=old_uv(p3,mirror,fi)
            sx=min(max(int(ou[0]*W),0),W-1);sr=min(max(int(ou[1]*H),0),H-1)   # pixel rows are bottom-origin (row = v*H)
            out[H-1-y,x]=src[sr,sx];cov+=1
print('texels',cov)
im=bpy.data.images.new('o',W,H,alpha=True);im.colorspace_settings.name='Non-Color';im.pixels=out.ravel().tolist();im.filepath_raw=fout;im.file_format='PNG';im.save()
print('SAVED',fout)
