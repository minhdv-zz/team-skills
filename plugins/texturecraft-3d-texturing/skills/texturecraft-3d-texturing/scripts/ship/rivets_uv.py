"""Rivet atlas in UV space for gold parts listed in /tmp/gold_parts.json; writes RGBA npy (convert to grey for an Overlay layer). Usage: blender -b --python rivets_uv.py -- in.fbx out.npy"""
import bpy,sys,bmesh,json,math
import numpy as np
from mathutils import kdtree
fbx,out=sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx)
SKIP=set('wooden pirate ship 3d model.%03d'%i for i in (28,31,33,35,36,37,38,39,42,43,44,57,60,61,68,69,3,4,6,7,9,10,11,12,13,77,1,40,24,41,8,56))
SKIP|={'Bowsprit_Ball','Bowsprit_Wrap','Mast_Tip_007','Mast_Tip_009','Stair_Step1'}
gold=[g for g in json.load(open('/tmp/gold_parts.json')) if g not in SKIP]
SP=0.32;R=0.05;N=2048
img=np.zeros((N,N,4),np.float32);tot=0
L=np.array([-0.45,0.8,0.4]);L/=np.linalg.norm(L)
for name in gold:
    o=bpy.data.objects.get(name)
    if o is None:continue
    bm=bmesh.new();bm.from_mesh(o.data);bm.transform(o.matrix_world);bm.faces.ensure_lookup_table();uv=bm.loops.layers.uv.active
    areas=np.array([f.calc_area() for f in bm.faces]);thr=0.5*np.percentile(areas,90)
    cand=[f for f in bm.faces if f.calc_area()>=thr and f.calc_center_median().x>-0.04 and len(f.verts)==4 and not (name=='wooden pirate ship 3d model' and f.calc_center_median().y<0.3)]
    cand.sort(key=lambda f:-f.calc_area())
    pts=[]
    for f in cand:
        c=np.array(f.calc_center_median())
        if pts and np.min(np.linalg.norm(np.array(pts)-c,axis=1))<SP:continue
        if np.linalg.norm(c-np.array([0.25,-2.99,1.94]))<0.12:continue
        if name=='wooden pirate ship 3d model' and any(np.linalg.norm(c-np.array(q))<0.12 for q in ([0.1,0.31,0.08],[0.08,1.83,0.14],[0.14,2.21,0.48],[0.14,2.44,0.98],[0.07,2.75,1.49])):continue
        if name=='Hull_Rim' and np.linalg.norm(c-np.array([0.39,2.71,1.56]))<0.4:continue
        pts.append(c)
    DROP={'wooden pirate ship 3d model.029':[[0.72,1.03,2.77],[0.75,1.04,2.42],[0.79,1.87,2.91]],'wooden pirate ship 3d model.045':[[0.74,1.3,2.92]]}
    for q in DROP.get(name,[]): pts=[p for p in pts if np.linalg.norm(p-np.array(q))>0.12]
    P=np.array(pts) if pts else np.zeros((0,3))
    if not len(P):continue
    tot+=len(P)
    for f in bm.faces:
        vs=[v.co for v in f.verts];us=[l[uv].uv for l in f.loops]
        for i in range(1,len(vs)-1):
            A=np.array([vs[0],vs[i],vs[i+1]]);U=np.array([[us[0].x,us[0].y],[us[i].x,us[i].y],[us[i+1].x,us[i+1].y]])*N
            if np.linalg.norm(np.cross(A[1]-A[0],A[2]-A[0]))<1e-9:continue
            cen=A.mean(0)
            if np.min(np.linalg.norm(P-cen,axis=1))>R*3+np.max(np.linalg.norm(A-cen,axis=1)):continue
            x0=int(max(U[:,0].min()-1,0));x1=int(min(U[:,0].max()+1,N-1));y0=int(max((N-U[:,1]).min()-1,0)) if False else None
            Y=N-U[:,1]
            y0=int(max(Y.min()-1,0));y1=int(min(Y.max()+1,N-1))
            gx,gy=np.meshgrid(np.arange(x0,x1+1)+0.5,np.arange(y0,y1+1)+0.5)
            (ax,ay),(bx,by),(cx,cy)=zip(U[:,0],Y)
            d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
            if abs(d)<1e-9:continue
            w1=((by-cy)*(gx-cx)+(cx-bx)*(gy-cy))/d;w2=((cy-ay)*(gx-cx)+(ax-cx)*(gy-cy))/d;w3=1-w1-w2
            m=(w1>=-0.001)&(w2>=-0.001)&(w3>=-0.001)
            if not m.any():continue
            pos=w1[...,None]*A[0]+w2[...,None]*A[1]+w3[...,None]*A[2]
            # texel world size
            auv=0.5*abs(d);a3=0.5*np.linalg.norm(np.cross(A[1]-A[0],A[2]-A[0]));tw=math.sqrt(a3/max(auv,1e-6))
            dd=np.linalg.norm(pos[:,:,None,:]-P[None,None,:,:],axis=3);k=dd.argmin(2);dm=dd.min(2)
            cp=P[k];rel=pos-cp;rn=dm/R
            edge=np.clip((1-rn)*R/(tw*1.2)+0.5,0,1)
            s=(rel@L)/R
            body=np.array([0.96,0.70,0.19])[None,None,:]*np.ones_like(rel)
            hi=np.clip(s*1.2,0,1)*(rn<0.7)*0.6
            ring=np.clip((rn-0.62)/0.2,0,1)*np.clip(0.5-s*0.8,0,1)
            col=body*(1-hi[...,None])+np.array([1.0,0.88,0.45])*hi[...,None]
            col=col*(1-ring[...,None]*0.75)+np.array([0.45,0.24,0.04])*ring[...,None]*0.75
            sub=img[y0:y1+1,x0:x1+1]
            alpha=edge*m
            upd=m&(alpha>sub[...,3])
            sub[...,:3][upd]=col[upd];sub[...,3][upd]=alpha[upd]
print('rivets',tot)
np.save(out,(np.clip(img,0,1)*255).astype(np.uint8))
