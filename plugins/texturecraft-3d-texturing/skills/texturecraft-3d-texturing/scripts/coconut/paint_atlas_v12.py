import sys,json,numpy as np,time;sys.path.insert(0,'/tmp/cp_work')
import fbx3d
from PIL import Image
FBX='/home/nghialt/Desktop/DataHDD1/Paseo/Coconut_Post/05_Texture/Coconut_Post_UV_v05_1mat_tri.fbx'
OUT='/tmp/cp_work/atlas_v12b/'
S=2048;R=1024
D=json.load(open('/home/nghialt/Desktop/DataHDD1/Paseo/Coconut_Post/05_Texture/materials.json'))
cls={p:k for k,v in D['by_material'].items() for p in v}
P=fbx3d.load_world(FBX)
names=sorted(P);pidx={n:i for i,n in enumerate(names)}
rng=np.random.default_rng(7)
# ---------- raster
part=np.full((S,S),-1,np.int16);poly=np.full((S,S),-1,np.int32);pos=np.zeros((S,S,3),np.float32);nrm=np.zeros((S,S,3),np.float32)
def cross2(o,a,b): return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
def triangulate(uv):
    n=len(uv)
    if n==3: return [(0,1,2)]
    area=0.5*sum(uv[i][0]*uv[(i+1)%n][1]-uv[(i+1)%n][0]*uv[i][1] for i in range(n));sg=1 if area>=0 else -1
    cr=[sg*cross2(uv[i],uv[(i+1)%n],uv[(i+2)%n]) for i in range(n)]
    if all(c>=-1e-12 for c in cr): return [(0,i,i+1) for i in range(1,n-1)]
    idx=list(range(n));tris=[];guard=0
    while len(idx)>3 and guard<10000:
        guard+=1;m=len(idx);cut=False
        for j in range(m):
            a,b,c=idx[j-1],idx[j],idx[(j+1)%m]
            if sg*cross2(uv[a],uv[b],uv[c])<=1e-14: continue
            ok=True
            for q in idx:
                if q in(a,b,c): continue
                d1=cross2(uv[a],uv[b],uv[q]);d2=cross2(uv[b],uv[c],uv[q]);d3=cross2(uv[c],uv[a],uv[q])
                if (d1*sg>=0 and d2*sg>=0 and d3*sg>=0): ok=False;break
            if ok: tris.append((a,b,c));idx.pop(j);cut=True;break
        if not cut: break
    if len(idx)==3: tris.append(tuple(idx))
    else: tris+=[(idx[0],idx[i],idx[i+1]) for i in range(1,len(idx)-1)]
    return tris
t0=time.time();pc=0
for n in names:
    V,polys=P[n];V=V/100.0
    for pi,(vi,uv) in enumerate(polys):
        pc+=1;X=V[vi]
        N=np.cross(X[1]-X[0],X[2]-X[0]) if len(X)>=3 else np.array([0,1,0.]);
        # Newell normal
        N=np.zeros(3)
        for i in range(len(X)):
            a,b=X[i],X[(i+1)%len(X)];N+=[(a[1]-b[1])*(a[2]+b[2]),(a[2]-b[2])*(a[0]+b[0]),(a[0]-b[0])*(a[1]+b[1])]
        N=N/(np.linalg.norm(N)+1e-12)
        for (i,j,k) in triangulate(uv.astype(float)):
            Q=uv[[i,j,k]].astype(float)*S;Q[:,1]=Q[:,1]  # texel space, v up -> flip later
            d=(Q[1,1]-Q[2,1])*(Q[0,0]-Q[2,0])+(Q[2,0]-Q[1,0])*(Q[0,1]-Q[2,1])
            if abs(d)<1e-9: continue
            x0,y0=np.floor(Q.min(0)).astype(int)-1;x1,y1=np.ceil(Q.max(0)).astype(int)+1
            x0=max(x0,0);y0=max(y0,0);x1=min(x1,S-1);y1=min(y1,S-1)
            xs,ys=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
            l1=((Q[1,1]-Q[2,1])*(xs-Q[2,0])+(Q[2,0]-Q[1,0])*(ys-Q[2,1]))/d
            l2=((Q[2,1]-Q[0,1])*(xs-Q[2,0])+(Q[0,0]-Q[2,0])*(ys-Q[2,1]))/d
            l3=1-l1-l2;m=(l1>=-1e-6)&(l2>=-1e-6)&(l3>=-1e-6)&(part[y0:y1+1,x0:x1+1]<0)
            if not m.any(): continue
            Pi=l1[...,None]*X[[i]]+l2[...,None]*X[[j]]+l3[...,None]*X[[k]]
            sl=(slice(y0,y1+1),slice(x0,x1+1))
            part[sl][m]=pidx[n];poly[sl][m]=pc;pos[sl][m]=Pi[m];nrm[sl][m]=N
print('raster',round(time.time()-t0,1),'s polys',pc,'coverage',(part>=0).mean().round(3),flush=True)
valid=part>=0
# ---------- per-part frames
C=np.zeros((len(names),3));E=np.zeros((len(names),3,3));EXT=np.zeros((len(names),3))
for n in names:
    i=pidx[n];V=P[n][0]/100.0;c=V.mean(0);u,s,vt=np.linalg.svd(V-c,full_matrices=False)
    C[i]=c;E[i]=vt;pr=(V-c)@vt.T;EXT[i]=np.maximum(pr.max(0)-pr.min(0),1e-3)
pm=np.clip(part,0,None)
Pl=pos-C[pm]                                   # local offset
A=np.einsum('hwk,hwjk->hwj',Pl,E[pm])          # coordinates along e1,e2,e3 (metres)
# ---------- noise
def h3(i,seed):
    x=(i[...,0]*374761393+i[...,1]*668265263+i[...,2]*2147483647+seed*1274126177).astype(np.uint64)&np.uint64(0xFFFFFFFF)
    x=((x^(x>>np.uint64(13)))*np.uint64(1274126177))&np.uint64(0xFFFFFFFF);x=x^(x>>np.uint64(16))
    return (x&np.uint64(0xFFFF)).astype(np.float32)/65535.0
def vn(Pp,f,seed=1,aniso=None):
    p=Pp*f
    i=np.floor(p).astype(np.int64);fr=(p-i).astype(np.float32);u=fr*fr*(3-2*fr);o=0
    for dx in(0,1):
        for dy in(0,1):
            for dz in(0,1):
                w=(u[...,0] if dx else 1-u[...,0])*(u[...,1] if dy else 1-u[...,1])*(u[...,2] if dz else 1-u[...,2])
                o=o+w*h3(i+np.array([dx,dy,dz]),seed)
    return o*2-1
def fbm(Pp,f,seed=1,oct=3):
    o=0;a=1;tot=0
    for k in range(oct): o=o+a*vn(Pp,f*2**k,seed+k);tot+=a;a*=0.5
    return o/tot
sm=lambda e0,e1,x:np.clip((x-e0)/(e1-e0),0,1)**2*(3-2*np.clip((x-e0)/(e1-e0),0,1))
# per part / per poly randoms
rp=rng.standard_normal(len(names));hp=rng.standard_normal(len(names))
polyrand=np.random.default_rng(3).standard_normal(pc+2)
Rpart=rp[pm];Hpart=hp[pm];Rpoly=polyrand[np.clip(poly,0,None)]
clsarr=np.array([cls[n] for n in names]);ca=clsarr[pm]
def isc(*ks): return np.isin(ca,ks)
Pw=pos.astype(np.float32)
# ---------- TONE (rgb)
amp=np.zeros((S,S),np.float32);pamp=np.zeros((S,S),np.float32)
for k,(a_,p_) in dict(plank=(.17,.05),oak=(.12,.03),dark=(.10,.03),wall=(.04,.03),stone=(.14,.05),ivory=(.05,.02),red=(.06,.02),
    deep=(.10,.03),tile=(.10,.03),mint=(.10,.03),leaf=(.11,.0),lime=(.11,.0),sand=(.02,.0),shade=(.02,0),blue=(.0,0),sea=(.0,0)).items():
    m=ca==k;amp[m]=a_;pamp[m]=p_
amp[ca=='Warm steel']=.07
g=amp*np.clip(Rpart,-2.2,2.2)+pamp*np.clip(Rpoly,-2,2)
g+=0.05*fbm(Pw,1.6,11)+0.035*fbm(Pw,7,12)
shin=isc('deep','tile','mint')
ylow=(Pw[...,1]-(C[pm][...,1]-EXT[pm][...,0]/2))
# lighter toward bottom of each shingle (front edge), darker at top where it tucks under
yy=Pw[...,1];ymin=np.zeros(len(names));ymax=np.zeros(len(names))
for n in names: v=P[n][0][:,1]/100;ymin[pidx[n]]=v.min();ymax[pidx[n]]=v.max()
tv=(yy-ymin[pm])/np.maximum(ymax[pm]-ymin[pm],1e-3)
g=g+np.where(shin,+0.06*(tv-0.5)+0.10*sm(0.55,0.9,tv)*(0.55+0.45*vn(Pw,3.0,111)),0)
g=g+np.where(isc('leaf','lime','wall','sand'),0.0,0)
tint=0.12*amp*np.clip(Hpart,-2,2)
rope=np.isin(np.array(names)[pm],['Mooring wrap','Mooring wrap.001','Mooring wrap.002','Mooring wrap.003'])
phi=np.arctan2(A[...,1],A[...,0]);sr=4*phi/np.pi+A[...,2]/0.11+0.3*fbm(Pw,6,71,2)
phi=np.arctan2(Pw[...,2]-C[pm][...,2],Pw[...,0]-C[pm][...,0]);rho=np.sqrt((Pw[...,0]-C[pm][...,0])**2+(Pw[...,2]-C[pm][...,2])**2)
rho0=np.zeros(len(names))
for n_ in ['Mooring wrap','Mooring wrap.001','Mooring wrap.002','Mooring wrap.003']:
    mm=part==pidx[n_];rho0[pidx[n_]]=np.median(rho[mm])
psi=np.arctan2(Pw[...,1]-C[pm][...,1],rho-rho0[pm])
sr=10*phi/(2*np.pi)+psi/(2*np.pi)
twist=np.sin(2*np.pi*sr);dark=1-sm(0.0,0.30,np.abs(np.sin(np.pi*sr)))
g=np.where(rope,g-0.05+0.34*twist-0.30*dark,g)
tone=np.stack([g+tint,g+0.1*tint,g-tint],-1)
# ---------- GRAIN
wood=isc('plank','oak','dark')
th=(np.arange(len(names))*2.399)%(2*np.pi)
a2=A[...,1];a3=A[...,2];a1=A[...,0]
s_=a2*np.cos(th[pm])+a3*np.sin(th[pm])
warp=0.10*fbm(Pw,2.0,21,2)
line=np.abs(np.sin(np.pi*(s_*6.5+warp+Rpart*3)))
lg=-0.46*(1-sm(0.0,0.20,line))
line2=np.abs(np.sin(np.pi*(s_*15.0+0.08*fbm(Pw,3.0,27,2)+Rpart*5)))
lg=lg-0.16*(1-sm(0.0,0.16,line2))
_rk=np.random.default_rng(11);rk=_rk.uniform(-0.5,0.5,(len(names),2));hk=_rk.random(len(names))<0.65
ka=rk[:,0]*EXT[:,0]*0.8;ks=rk[:,1]*0.10
dk1=(a1-ka[pm])/0.075;dk2=(s_-ks[pm])/0.022
knot=np.exp(-(dk1**2+dk2**2))*hk[pm]
rk2=np.sqrt(dk1**2*0.6+dk2**2*2.2);kring=np.exp(-((rk2-1.9)/0.45)**2)*hk[pm]
lg=lg-0.62*knot-0.24*kring
qloc=np.stack([a1*0.35,a2*9,a3*9],-1).astype(np.float32);streak=0.12*fbm(qloc,1.0,23,3)+0.10*vn(np.stack([a1*0.6,a2*9,a3*9],-1),3.0,24)
grain=lg+streak
# trunk rings
tr=(ca=='oak')&(np.array(names)[pm]=='Trunk')
TRP=EXT[pidx['Trunk']][0]/9.0;print('trunk len',EXT[pidx['Trunk']][0],'period',TRP)
rings=np.abs(np.sin(np.pi*(a1/TRP+0.5+0.04*fbm(Pw,6,31,2))))
grain=np.where(tr,-0.85*(1-sm(0.0,0.16,rings))+0.10*(sm(0.4,1,rings)-0.5)+0.04*fbm(Pw,12,32),grain)
# ---------- LEAF
leaf=isc('leaf','lime')
lf=np.zeros((S,S),np.float32)
leafnames=[n for n in names if cls[n] in('leaf','lime')]
cent=np.array([C[pidx[n]] for n in leafnames]);fb_leaf=0.05*fbm(Pw,12,41,2)
for n in leafnames:
    idx=pidx[n];m=part==idx;ys,xs=np.nonzero(m)
    if len(xs)<30: continue
    P2=np.stack([xs,ys],1).astype(np.float64);mu=P2.mean(0)
    _,_,vt=np.linalg.svd(P2-mu,full_matrices=False);u1,u2=vt[0],vt[1]
    a_=(P2-mu)@u1;c_=(P2-mu)@u2
    # base -> tip: end nearer the local crown (mean centroid of leaves within 1.8 m) is the base
    me=C[idx];near=[cent[i] for i,k in enumerate(leafnames) if np.linalg.norm(cent[i]-me)<1.8]
    pos3=Pw[ys,xs];lo=a_<=np.percentile(a_,12);hi=a_>=np.percentile(a_,88);p_lo=pos3[lo].mean(0);p_hi=pos3[hi].mean(0)
    if len(near)>1:
        crown_l=np.mean(near,0);flip=np.linalg.norm(p_hi-crown_l)<np.linalg.norm(p_lo-crown_l)
    else: flip=p_hi[1]<p_lo[1]
    if flip: a_=-a_
    amin,amax=a_.min(),a_.max();Ln=amax-amin;t_=(a_-amin)/Ln
    nb=24;edges=np.linspace(amin,amax,nb+1);cen=[];hw=[];sc=[]
    for k in range(nb):
        sel=(a_>=edges[k])&(a_<=edges[k+1])
        if sel.sum()<4: continue
        cen.append(0.5*(c_[sel].max()+c_[sel].min()));hw.append(0.5*(c_[sel].max()-c_[sel].min()));sc.append(0.5*(edges[k]+edges[k+1]))
    sc=np.array(sc);cen=np.array(cen);hw=np.array(hw)
    fc=np.polyfit(sc,cen,2 if len(sc)>=6 else 1);hwf=np.polyfit(sc,hw,3 if len(sc)>=8 else 1)
    mid=np.polyval(fc,a_);half=np.maximum(np.polyval(hwf,a_),3.0)
    cr=c_-mid;q_=cr/half
    rib=np.exp(-(cr/np.maximum(0.07*half,2.5))**2)
    pitch=Ln/10.0;ph=(a_-np.abs(cr)/np.tan(np.radians(40)))/pitch      # symmetric herringbone, 40 deg, towards the tip
    vein=(0.5+0.5*np.cos(2*np.pi*ph))**8
    aq=np.abs(q_)
    lf[ys,xs]=(0.30*(t_-0.5)+0.28*rib*(1-0.4*t_)-0.17*vein*sm(0.10,0.25,aq)*(1-0.5*t_)*(1-0.6*sm(0.8,1.0,aq))-0.12*sm(0.75,1.0,aq)+fb_leaf[ys,xs]).astype(np.float32)
# ---------- SAND
bi=pidx['Beach'];sand=ca=='sand'
yb=Pw[...,1]
wet=1-sm(0.00,0.17,yb)
sg_=0.12*fbm(Pw,2.4,51)+0.09*fbm(Pw,10,52,2)+0.09*vn(Pw,55,53)+0.12*(vn(Pw,110,54)>0.55)*1.0-0.12*(vn(Pw,95,55)>0.55)
sg_=sg_-0.28*wet+0.06*sm(0.2,0.37,yb)
# ---------- COLOR: water + glass
beach=P['Beach'][0]/100
# distance from beach footprint (xz)
G=220;ext=4.6;gx=np.linspace(-ext,ext,G)
bt=[];
for vi,uv in P['Beach'][1]:
    X=(P['Beach'][0][vi]/100)
    for i in range(1,len(X)-1): bt.append((X[0],X[i],X[i+1]))
mask=np.zeros((G,G),bool)
ex,ez=np.meshgrid(gx,gx)
for (p0,p1,p2) in bt:
    Q=np.array([[p0[0],p0[2]],[p1[0],p1[2]],[p2[0],p2[2]]]);d=(Q[1,1]-Q[2,1])*(Q[0,0]-Q[2,0])+(Q[2,0]-Q[1,0])*(Q[0,1]-Q[2,1])
    if abs(d)<1e-12: continue
    lo=np.clip(((Q.min(0)+ext)/(2*ext)*(G-1)).astype(int)-1,0,G-1);hi=np.clip(((Q.max(0)+ext)/(2*ext)*(G-1)).astype(int)+2,0,G-1)
    xs=ex[lo[1]:hi[1],lo[0]:hi[0]];zs=ez[lo[1]:hi[1],lo[0]:hi[0]]
    l1=((Q[1,1]-Q[2,1])*(xs-Q[2,0])+(Q[2,0]-Q[1,0])*(zs-Q[2,1]))/d;l2=((Q[2,1]-Q[0,1])*(xs-Q[2,0])+(Q[0,0]-Q[2,0])*(zs-Q[2,1]))/d
    mm=(l1>=0)&(l2>=0)&(1-l1-l2>=0);mask[lo[1]:hi[1],lo[0]:hi[0]]|=mm
inside=np.argwhere(mask);edge=[]
mk=mask.copy();b=mask&~(np.roll(mask,1,0)&np.roll(mask,-1,0)&np.roll(mask,1,1)&np.roll(mask,-1,1));bp=np.argwhere(b)
bpts=np.stack([gx[bp[:,1]],gx[bp[:,0]]],1)
gridp=np.stack([ex.ravel(),ez.ravel()],1)
dist=np.sqrt(((gridp[:,None,:]-bpts[None,::2,:])**2).sum(-1)).min(1).reshape(G,G);dist[mask]=0
def look(x,z):
    fx=(x+ext)/(2*ext)*(G-1);fz=(z+ext)/(2*ext)*(G-1);i=np.clip(fx,0,G-1.001).astype(int);j=np.clip(fz,0,G-1.001).astype(int);u=fx-i;v=fz-j
    return (dist[j,i]*(1-u)*(1-v)+dist[j,i+1]*u*(1-v)+dist[j+1,i]*(1-u)*v+dist[j+1,i+1]*u*v)
water=ca=='sea'
dw=look(Pw[...,0],Pw[...,2])
RDISC=4.24;rr_=np.hypot(Pw[...,0],Pw[...,2]);de_=np.clip(RDISC-rr_,0,None)
Eg=sm(0.12,0.35,de_)**0.5;Egr=Eg   # v12: only the narrow rim strip: nothing at de<=0.12, ramp to the v10 look at 0.35 m          # v11: no foam / white streaks within ~0.7 m (16%) of the disc rim, none at all inside ~0.4 m
EC=srgb('#1296 9e'.replace(' ','')) if False else np.array([18,150,158],np.float32)/255
def srgb(h): return np.array([int(h[i:i+2],16) for i in(1,3,5)],np.float32)/255
shal=srgb('#62f0d2');deep=srgb('#0eb9b2')
tw=sm(0.0,1.7,dw+0.12*fbm(Pw,2.0,61))[...,None]
wc=shal*(1-tw)+deep*tw
wc=wc+0.025*fbm(Pw,3.5,64,3)[...,None]
Ge=(1-sm(0.12,0.35,de_))[...,None]            # v11: dark blue towards the rim
side_=sm(0.0,-0.23,Pw[...,1])[...,None]
wc=wc*(1-Ge)+(EC*(1-0.10*side_))*Ge
wcn=wc.copy()
foamc=srgb('#f8fffb')
bc=np.array([float(np.mean(P['Beach'][0][:,0]))/100,float(np.mean(P['Beach'][0][:,2]))/100])
vx=Pw[...,0]-bc[0];vz=Pw[...,2]-bc[1];vn_=np.sqrt(vx**2+vz**2)+1e-6
fdir=np.array([0.65,0.76]);frontness=np.clip(0.5+0.5*((vx*fdir[0]+vz*fdir[1])/vn_),0,1)
width=0.12+0.21*frontness**1.3
# per-leg signed distance (to the post surface) and nearest-leg cell
legn=[n_ for n_ in names if n_.startswith(('Pier leg','Bollard'))]
dsurf=[];
for n_ in legn:
    Vv=P[n_][0]/100;rad=0.5*max(np.ptp(Vv[:,0]),np.ptp(Vv[:,2]));lc=Vv.mean(0)
    dsurf.append(np.sqrt((Pw[...,0]-lc[0])**2+(Pw[...,2]-lc[2])**2)-rad);print('leg',n_,'rad',round(rad,2))
dsurf=np.stack(dsurf,0);dmin=dsurf.min(0);cell=dsurf.argmin(0)
keep=sm(0.30,0.70,dmin)            # big sweeps stay clear of the rings
fb=(1-sm(0.03,width+0.10*fbm(Pw,3,81,2),dw))*keep
for i,(d0,th_) in enumerate(((0.72,0.065),(1.25,0.07),(1.85,0.075),(2.5,0.08))):
    gate=sm(-0.30,0.10,fbm(Pw,0.55,83+i,2))*frontness**1.1
    arc=np.exp(-((dw-d0-0.20*fbm(Pw,1.1,82+i,2))/th_)**2)
    fb=np.maximum(fb,0.97*arc*gate*keep)
fb_arc=fb.copy();fb=np.zeros_like(fb)
# one clean ring per post: inner foam collar + soft outer ring, no overlap (own cell only)
for j,n_ in enumerate(legn):
    dj=dsurf[j]
    own=(cell==j)
    collar=(1-sm(0.02,0.11,dj))
    ring=np.exp(-((dj-0.17-0.025*fbm(Pw,6,91+j,2))/0.065)**2)
    ring_o=np.exp(-((dj-0.36-0.03*fbm(Pw,5,95+j,2))/0.045)**2)*0.75
    fb=np.maximum(fb,np.where(own,np.maximum(collar,np.maximum(ring,ring_o)),0))
fb=np.clip(fb,0,1)*(dw>0.0)
fa_=sm(0.03,0.88,np.clip(fb_arc,0,1)*(dw>0.0))*Eg;fr_=sm(0.03,0.88,fb)*Egr   # v11: sweeps/shore cut at 0.4-0.7 m, post rings cut at 0.22-0.5 m from the rim
fb=np.maximum(fa_,fr_)
wc=wc*(1-fb[...,None])+foamc*fb[...,None]
# glass: gradient + gloss streak (in local plane)
gl=ca=='blue'
gq=A[...,1]/ (EXT[pm][...,1]/2+1e-6);gr=A[...,2]/(EXT[pm][...,2]/2+1e-6)
rad=np.sqrt(gq**2+gr**2)
gcol=srgb('#5aa8d4')*(1-0.45*sm(0.2,1.0,rad))[...,None]+srgb('#5fd0f0')*(0.4*sm(1.0,0.0,rad))[...,None]
gloss=np.exp(-((gq+gr+0.55)/0.18)**2)*0.6*(rad<0.95)
gcol=gcol*(1-gloss[...,None])+gloss[...,None]
color=np.zeros((S,S,3),np.float32)+0.5
color[water]=wc[water];color[gl]=gcol[gl]
# ---------- output (grey images neutral 128), downsample, dilate
def down(img):
    ch=img.shape[-1] if img.ndim==3 else None
    a=img.reshape(R,S//R,R,S//R,-1 if ch else 1).mean((1,3)) if ch else img.reshape(R,S//R,R,S//R).mean((1,3))
    return a
vm=valid.astype(np.float32).reshape(R,2,R,2).mean((1,3))
def tolin(x): x=np.clip(x,0,1);return np.where(x<=0.04045,x/12.92,((x+0.055)/1.055)**2.4)
def toS(x): x=np.clip(x,0,1);return np.where(x<=0.0031308,x*12.92,1.055*x**(1/2.4)-0.055)
def finish(img,neutral,name,relin=True):
    if relin: img=toS(0.5+(tolin(img)-tolin(128/255)))
    a=down(img);w=vm
    if a.ndim==2: a=a[...,None]
    # normalised average over valid samples only
    fil=np.where(valid[...,None] if img.ndim==3 else valid,img if img.ndim==3 else img[...,None],0).astype(np.float32)
    num=fil.reshape(R,2,R,2,-1).sum((1,3));den=np.maximum(valid.astype(np.float32).reshape(R,2,R,2).sum((1,3)),1)[...,None]
    a=num/den;has=(vm>0)
    # dilate 8 px
    for _ in range(8):
        new=a.copy();nh=has.copy()
        for dy,dx in((1,0),(-1,0),(0,1),(0,-1)):
            sa=np.roll(a,(dy,dx),(0,1));sh=np.roll(has,(dy,dx),(0,1))
            m=(~nh)&sh;new[m]=sa[m];nh|=m
        a=new;has=nh
    a=np.where(has[...,None],a,float(toS(0.5)) if relin else neutral)
    im=np.clip(a*255+0.5,0,255).astype(np.uint8)
    if im.shape[-1]==1: im=im[...,0]
    # v up -> image y down
    Image.fromarray(im[::-1]).save(OUT+name);print('saved',name,flush=True)
tone=tone-tone[valid].mean(0)
finish(128/255+tone*1.0,0.5,'tone.png')
wm=wood&~np.isin(np.array(names)[pm],['Coconut','Coconut.001','Coconut.002'])
grain=grain-grain[wm].mean()
finish(np.repeat((0.5+grain*1.0)[...,None],3,-1),0.5,'grain.png')
lf=lf-lf[leaf].mean()
finish(np.repeat((0.5+lf)[...,None],3,-1),0.5,'leaf.png')
sg_=sg_-sg_[sand].mean()
finish(np.repeat((0.5+sg_)[...,None],3,-1),0.5,'sand.png')
finish(color,0.5,'color.png',relin=False)
# v11: Multiply fade for the Foam edge / Pier wash meshes (white pieces) near the rim: white -> water colour
fp=np.isin(np.array(names)[pm],[n_ for n_ in names if n_.startswith(('Foam edge','Pier wash'))])
isw=np.isin(np.array(names)[pm],[n_ for n_ in names if n_.startswith('Pier wash')])
kk=(1-sm(0.08,0.15,de_))*fp      # v12: white meshes faded only in the rim strip (de<=0.15 m)
tgt=np.clip(tolin(wcn)/0.93,0,1)
ff=toS(1.0*(1-kk[...,None])+tgt*kk[...,None])
finish(ff.astype(np.float32),1.0,'foamfade.png',relin=False)
# part-id map for QA
np.save(OUT+'part.npy',part);np.save(OUT+'names.npy',np.array(names));np.save(OUT+'pos.npy',Pw)

# ---- outline (Multiply) and shingle edge light (Screen), crisp
d=np.zeros(part.shape,np.float32);cur=valid.copy()
for k in range(1,25):
    n=cur.copy()
    for dy,dx in((1,0),(-1,0),(0,1),(0,-1)): n&=(np.roll(part,(dy,dx),(0,1))==part)
    d[cur&~n]=k;cur=n
d[cur]=25
roofm=np.isin(ca,['deep','tile','mint'])
dkb=1-sm(10,13,d)
wlow=1-sm(0.42,0.72,tv)
# bright lower rim, tinted per row (Screen): c solves 1-(1-b)(1-c)=t in linear light
def L_(c): return tolin(np.array(c,np.float64)/255.0)
rows={'deep':((19,148,144),(70,205,195)),'tile':((60,203,182),(140,240,215)),'mint':((146,242,199),(215,255,235))}
bot=np.zeros((S,S,3),np.float32)
w=np.clip(dkb*(0.15+0.85*wlow)*1.35,0,1)
for k,(bc,tc) in rows.items():
    b_=L_(bc);t_=L_(tc);c_=np.clip(1.45*(1-(1-t_)/(1-b_)),0,1);print('row',k,'screen colour lin',c_.round(3))
    bot=np.where((ca==k)[...,None],w[...,None]*c_[None,None,:],bot)
bot=np.where(valid[...,None],bot,0)
finish(toS(bot),0.0,'outline.png',relin=False)
lt=(1-sm(4.5,6.5,d))*(0.30+0.70*sm(0.10,0.55,tv))*0.75+0.55*sm(0.90,0.95,tv)
topl=np.where(roofm,np.clip(lt,0,1)*0.80,0.0)
finish(np.repeat(toS(topl)[...,None],3,-1),0.0,'shlight.png',relin=False)
np.save(OUT+'m_d.npy',d);np.save(OUT+'m_tv.npy',tv.astype(np.float32));np.save(OUT+'m_ca.npy',np.array([{'deep':1,'tile':2,'mint':3}.get(c,0) for c in clsarr],np.int8)[pm]*valid)
