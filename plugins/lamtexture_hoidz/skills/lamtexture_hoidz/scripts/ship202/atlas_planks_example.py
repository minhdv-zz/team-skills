"""Ship202 plank atlas builder (final version, v23). Run: uv run --with pillow --with numpy --with scipy python -I atlas_planks_example.py
ORDER: islands_world_dump.py -> classify_islands_example.py -> split_by_class.py -> (texturecraft new + bake) -> posmap_all.py <split.fbx> posmap_all.npz -> this file.
Inputs (absolute paths to the Ship202 job, edit D): posmap_all.npz, codex_work/out*/ swatches (hull_A.png: 6 planks, seams at k/6).
IMPORTANT: only `vn=-zv` (hull/transom/cabin plank coordinate, absolute height + sheer offset) is used. The cross-section arc code (arc/tt/S), the keel-wrap variables (arc_b/below/sm_) and the comment 'iso normalised height' are LEFT-OVER from earlier tries and have NO effect; do not reuse them (rule 33).
"""
import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
D='/home/minhdv/Documents/TextureCraft/ship202/'
P=np.load(D+'posmap_all.npz'); pos=P['pos']; nrm=P['nrm']; pid=P['pid']; names=list(P['names'])
N=2048
def cls(n): return pid==names.index(n)
def load(n,thick=0):
    im=np.array(Image.open(D+f'codex_work/out/{n}.png').convert('RGB')).astype(np.float32)
    if thick:
        for c in range(3): pass
        lum=im.mean(2); med=np.median(lum)
        dark=ndi.minimum_filter(lum,size=2*thick+1)<0.62*med
        # push groove pixels darker: min filter on every channel
        im=np.stack([ndi.minimum_filter(im[...,c],size=2*thick+1)*0.0+np.where(dark,np.minimum(im[...,c],ndi.minimum_filter(im[...,c],size=2*thick+1)),im[...,c]) for c in range(3)],2)
    return im
def sample(tex,col,row):
    H,W,_=tex.shape; out=np.zeros(col.shape+(3,),np.float32)
    cc=(col%1.0)*W; rr=(row%1.0)*H
    for c in range(3): out[...,c]=ndi.map_coordinates(tex[...,c],[rr,cc],order=1,mode='grid-wrap')
    return out
atlas=np.zeros((N,N,3),np.float32)
valid=np.zeros((N,N),bool)
X,Y,Z=pos[...,0],pos[...,1],pos[...,2]
# ---- sheer height along y (from hull pixels) ----
h=cls('ship_hull')
ys=Y[h]; zs=Z[h]
bins=np.linspace(-2.4,2.5,50); sh=np.full(len(bins)-1,np.nan)
for i in range(len(bins)-1):
    m=(ys>=bins[i])&(ys<bins[i+1]);
    if m.sum()>20: sh[i]=np.percentile(zs[m],97)
idx=np.arange(len(sh)); ok=~np.isnan(sh); sh=np.interp(idx,idx[ok],sh[ok]); sh=ndi.gaussian_filter1d(sh,4)
def sheer(y): return np.interp(y,(bins[:-1]+bins[1:])/2,sh)
kl=np.full(len(bins)-1,np.nan)
for i in range(len(bins)-1):
    m_=(ys>=bins[i])&(ys<bins[i+1])
    if m_.sum()>20: kl[i]=np.percentile(zs[m_],2)
ii=np.arange(len(kl)); okk=~np.isnan(kl); kl=ndi.gaussian_filter1d(np.interp(ii,ii[okk],kl[okk]),4)
def keel(y): return np.interp(y,(bins[:-1]+bins[1:])/2,kl)
T=0.85
hullt=np.array(Image.open(D+'codex_work/out2/hull_A.png').convert('RGB')).astype(np.float32)
_H=hullt.shape[0]; _lum=hullt.mean((1,2)); P=_H/6.0
_m=[]
for k in range(6):
    c=int(round(k*P)); off=np.arange(-14,15); idx=(c+off)%_H
    _m.append(c+off[np.argmin(_lum[idx])])
_te=np.concatenate([np.arange(6)*P,[_H]]); _me=np.concatenate([np.array(_m,np.float32),[_m[0]+_H]])
_src=np.interp(np.arange(_H,dtype=np.float32),_te,_me)
_r0=np.floor(_src).astype(int); _w=(_src-_r0)[:,None,None]
hullt=(1-_w)*hullt[_r0%_H]+_w*hullt[(_r0+1)%_H]
# remove the swatch's light tan lip under every seam: copy the plank's own colour (rows t+12) over rows t+2..t+9, keep the dark seam
_ref=hullt.copy()
for k in range(6):
    t=int(round(k*P))
    for d in range(2,10):
        w=0.92 if d<8 else 0.6
        hullt[(t+d)%_H]=(1-w)*_ref[(t+d)%_H]+w*_ref[(t+12)%_H]
# ---- calmer wood like tier 1: keep each plank's vertical gradient, cut grain contrast to 40% ----
_Hh=hullt.shape[0]; _P=_Hh/6.0
for _k in range(6):
    _t=int(round(_k*_P)); _rows=[(_t+d)%_Hh for d in range(8,int(_P)-3)]
    _blk=hullt[_rows]                                   # (rows, W, 3)
    _prof=ndi.gaussian_filter(_blk.mean(1,keepdims=True),(3,0,0))   # per-row mean colour, smoothed
    _prof=np.repeat(_prof,_blk.shape[1],axis=1)
    hullt[_rows]=_prof+0.40*(_blk-_prof)
deckt=load('deck_planks',1)
# hull: sections parallel to sheer, arc measured from the beam line, parameters smoothed along y
trans=(np.abs(nrm[...,1])>0.6)&(Y>1.0)
side=h&~trans
v=np.zeros_like(X); u=Y.copy()
bw=0.05; y0=-2.4; nbin=int(5.0/bw)
bi=np.floor((Y-y0)/bw).astype(int)
AX=np.full(nbin,np.nan); Z0=np.full(nbin,np.nan); HZ=np.full(nbin,np.nan)
for b in range(nbin):
    m=side&(bi==b)
    if m.sum()<60: continue
    x=-X[m]; z=Z[m]; AX[b]=x.max(); Z0[b]=np.median(z[x>x.max()-0.04]); HZ[b]=max(Z0[b]-z.min(),0.2)
okb=~np.isnan(AX); idxb=np.arange(nbin)
def fill(A):
    A=np.interp(idxb,idxb[okb],A[okb]); return ndi.gaussian_filter1d(A,2,mode='nearest')
AX,Z0,HZ=fill(AX),fill(Z0),fill(HZ)
AX=ndi.gaussian_filter1d(AX,5,mode='nearest'); Z0=ndi.gaussian_filter1d(Z0,5,mode='nearest'); HZ=ndi.gaussian_filter1d(HZ,5,mode='nearest')
ys_=np.clip((Y-y0)/bw-0.5,0,nbin-1)
axp=np.interp(ys_,idxb,AX); z0p=np.interp(ys_,idxb,Z0); hzp=np.interp(ys_,idxb,HZ)
xi=(-X)/np.maximum(axp,1e-3); ze=(Z-z0p)/hzp
phi=np.arctan2(ze,xi)
pm=side&np.isfinite(phi)
ed=np.linspace(-1.7,1.5,161); ib=np.clip(np.digitize(phi[pm],ed)-1,0,159)
cx=np.full(160,np.nan); cz=np.full(160,np.nan); cp=(ed[:-1]+ed[1:])/2
for j in range(160):
    mm=ib==j
    if mm.sum()>30: cx[j]=xi[pm][mm].mean(); cz[j]=ze[pm][mm].mean()
ok=~np.isnan(cx); cx=np.interp(cp,cp[ok],cx[ok]); cz=np.interp(cp,cp[ok],cz[ok])
cx=ndi.gaussian_filter1d(cx,2); cz=ndi.gaussian_filter1d(cz,2)
arc=np.concatenate([[0],np.cumsum(np.hypot(np.diff(cx),np.diff(cz)))])  # increasing with phi
arc=arc-np.interp(0.0,cp,arc)
tt=np.interp(phi,cp,arc)
S=0.5*(axp+hzp)*1.0
v=np.where(side,-tt*S,v)   # downwards positive
# --- planks: evenly spaced, follow the length of the ship (iso normalised height between keel and sheer) ---
km=np.median(kl)
Dm=np.median(sheer(np.linspace(-2.1,2.1,60)))-km
sh_mid=np.median(sh)
Zs=Z-1.0*(sheer(Y)-sh_mid)                              # planks only follow 60% of the sheer rise; never the keel, so they stay straight and equally wide to the stern
hh=np.clip((Zs-km)/Dm,-0.3,3.0)
qh=np.clip(hh,-0.3,3.0); zv=km+Dm*qh   # strakes narrower toward the sheer (~0.67x), wider at the garboard
zb=km+0.42*Dm
x0=np.maximum(axp,0.3)*0.88
dxx=np.maximum(x0-(-X),0)
below=zv<zb
sg=np.clip((zb-zv)/0.45,0,1); sm_=sg*sg*(3-2*sg)
arc_b=(zb-zv)+0.6*dxx*sm_
vn=-zv   # no keel wrap: plain height-based planks (the wrap squeezed one plank into a sliver)
v=np.where(h,vn,v)
# transom: horizontal planks by height
u=np.where(trans,X,u)
hm=h
PXU=424.0
def H(n,k):
    r=np.sin(n*12.9898+k*78.233)*43758.5453; return r-np.floor(r)
def planks(mask,uu,vv,PWx,uscale,nails=False,Lbase=1.0):
    pc=(vv/PWx)
    n=np.floor(pc).astype(np.int64); r=H(n,1.0)
    t=0.05*(r-0.5)
    base=sample(hullt,(uu/uscale)[mask],(vv/(6*PWx))[mask])      # Codex swatch: 6 planks, grooves at k/6
    # --- staggered butt joints (tier 1 style): every plank has its own segment length and offset ---
    L=(Lbase*(0.8+0.7*H(n,2.0)))[mask]; off=H(n,3.0)[mask]*L
    s_=(uu[mask]+off)/L; fr=s_%1.0; seg=np.floor(s_).astype(np.int64)
    dpx=np.minimum(fr,1-fr)*L*PXU
    gj=np.exp(-(dpx/2.0)**2)                                      # thin gap
    sh=np.exp(-((fr*L*PXU-3.5)/3.0)**2)                           # soft shadow on the side that faces the next segment
    segt=0.04*(H(seg+n[mask]*7,4.0)-0.5)                                # each segment its own tone
    col=base*np.stack([1+t[mask]+segt,1+0.9*(t[mask]+segt),1+0.4*(t[mask]+segt)],1)
    col=col*(1-0.36*gj-0.08*sh)[:,None]
    if nails:
        f=(pc-n)[mask]; a=fr*L*PXU                               # px after the joint
        nl=np.zeros_like(a)
        for fy in (0.27,0.73):
            for ax in (9.0,):
                d=np.hypot(a-ax,(f-fy)*PWx*PXU); nl=np.maximum(nl,np.exp(-(d/3.0)**2))
        col=col*(1-0.50*nl)[:,None]
    return col
PW=0.18
atlas[hm]=planks(hm,u,v,PW,1.7,Lbase=3.4); valid|=hm
# panel (walls)
m=cls('ship_panel')
u=np.where(np.abs(nrm[...,0])>np.abs(nrm[...,1]),Y,X); v=vn
atlas[m]=planks(m,u,v,0.18,1.7,Lbase=1.3); valid|=m
# deck (+ cabin roof): planks along y, across x
m=cls('ship_deck')
dyb=np.linspace(-2.4,2.5,50); hwv=np.full(len(dyb)-1,np.nan)
for i_ in range(len(dyb)-1):
    mm_=m&(Y>=dyb[i_])&(Y<dyb[i_+1])
    if mm_.sum()>50: hwv[i_]=np.percentile(np.abs(X[mm_]),97)
ii_=np.arange(len(hwv)); ok_=~np.isnan(hwv); hwv=ndi.gaussian_filter1d(np.interp(ii_,ii_[ok_],hwv[ok_]),1.5)
hw=np.maximum(np.interp(Y,(dyb[:-1]+dyb[1:])/2,hwv),0.12)
xi=np.clip(np.abs(X)/hw,0,1.0)
PWd=0.16
vd=np.abs(X)   # straight planks parallel to the centreline (tier 1), constant width                                           # 6 planks from the centreline to the side, following the hull outline
col=planks(m,Y,vd,PWd,1.7,nails=True,Lbase=1.15)
atlas[m]=col*np.array([1.12,1.16,1.12]); valid|=m
# metal & rope by UV tiling
gx,gy=np.meshgrid(np.arange(N)/N,np.arange(N)/N)
metal=load('metal_plate'); rope=load('rope_gold')
m=cls('ship_metal'); atlas[m]=sample(metal,(gx*2)[m],(gy*2)[m]); valid|=m
m=cls('ship_rope'); atlas[m]=sample(rope,(gx*3.4)[m],(gy*3.4)[m]); valid|=m
# window glow ramp
win=cls('ship_window')
cent=np.array([[-0.57,1.79,1.25],[-0.23,1.22,1.20],[-0.21,2.35,1.24]])
d=np.stack([np.linalg.norm(pos-c,axis=2) for c in cent],0).min(0)
r=np.clip(d/0.17,0,1)
ramp=np.array([[255,236,40],[252,196,22],[244,150,14],[205,84,8]],np.float32); xs=np.array([0,0.35,0.65,1.0])
col=np.stack([np.interp(r,xs,ramp[:,c]) for c in range(3)],2)
atlas[win]=col[win]; valid|=win
# ---------- painted lighting (depth like tier 1) ----------
def smooth_n(mask,sg):
    n=np.zeros_like(nrm)
    mk=mask.astype(np.float32); den=np.maximum(ndi.gaussian_filter(mk,sg),1e-4)
    for c in range(3): n[...,c]=ndi.gaussian_filter(nrm[...,c]*mk,sg)/den
    l=np.linalg.norm(n,axis=2,keepdims=True)+1e-6; return n/l
L=np.array([-0.45,-0.30,0.84]); L=L/np.linalg.norm(L)
def light(mask,sg,lo,hi):
    n=smooth_n(mask,sg); lam=np.clip((n*L).sum(2),-0.3,1.0)
    return lo+(hi-lo)*np.clip((lam+0.3)/1.3,0,1)
for k,sg,lo,hi in (('ship_metal',2,0.62,1.22),('ship_wood',10,0.62,1.20),('ship_trim',6,0.8,1.12),('ship_rope',3,0.78,1.12)):
    m=cls(k); f=light(m,sg,lo,hi); atlas[m]=np.clip(atlas[m]*f[m][:,None],0,255)
# hull: vertical gradient, dark toward keel + soft key light
hm=cls('ship_hull')|cls('ship_panel')
f=light(hm,22,0.84,1.10)*(0.64+0.46*np.clip((Z-0.05)/1.0,0,1))
atlas[hm]=np.clip(atlas[hm]*f[hm][:,None],0,255)
dm=cls('ship_deck'); f=light(dm,15,0.9,1.05); atlas[dm]=np.clip(atlas[dm]*f[dm][:,None],0,255)
# rope: darker than reff (user preference) + deeper strand gaps
rm=cls('ship_rope'); atlas[rm]=np.clip(atlas[rm]*0.90,0,255)
# (cannon hole removed on user request: no painted black dot)
G={'ship_hull':1.19,'ship_deck':1.14,'ship_metal':1.20,'ship_panel':1.09,'ship_rope':1.22}
for k,g in G.items():
    m=cls(k); atlas[m]=np.clip(atlas[m]*g,0,255)
rm=cls('ship_rope'); atlas[rm]=np.clip(atlas[rm]*np.array([1.0,1.07,1.0]),0,255)
mm=cls('ship_metal'); lum=atlas[mm].mean(1,keepdims=True); atlas[mm]=np.clip(lum+0.62*(atlas[mm]-lum),0,255)
atlas[mm]=atlas[mm]*np.array([0.985,1.0,1.03])
from scipy.spatial import cKDTree
dmm=ndi.distance_transform_edt(mm)
border=mm&(dmm<8)
woodm=(cls('ship_hull')|cls('ship_panel')|cls('ship_deck')|cls('ship_wood'))
wp=pos[woodm][::3]; tree=cKDTree(wp)
bi_=np.argwhere(border); dist3,_=tree.query(pos[border],k=1)
contact=np.zeros((N,N),np.float32); contact[border]=(dist3<0.035)
contact=ndi.maximum_filter(contact,size=3)
edgef=1-0.26*contact*(1-np.clip(dmm/8.0,0,1))
rng=np.random.default_rng(3); nz=ndi.gaussian_filter(rng.standard_normal((N,N)).astype(np.float32),(0.7,5.0)); nz=nz/nz.std()
atlas[mm]=np.clip(atlas[mm]*(edgef[mm]*(1+0.035*nz[mm]))[:,None],0,255)
# rope: less saturated, stronger strand contrast
rr=cls('ship_rope'); lr=atlas[rr].mean(1,keepdims=True); atlas[rr]=lr+0.88*(atlas[rr]-lr)
mr=np.median(atlas[rr].mean(1)); atlas[rr]=np.clip(atlas[rr]*(1+0.30*((atlas[rr].mean(1,keepdims=True)-mr)/mr)),0,255)
# mast/yards: darker toward deck, lighter toward top
wm=cls('ship_wood'); atlas[wm]=np.clip(atlas[wm]*(0.82+0.22*np.clip((Z[wm]-0.8)/2.4,0,1))[:,None],0,255)
# ---- equalise plank tone by height (measured on the exported baseColor of v20): top hull planks were 22% darker/redder, cabin planks 12% lighter ----
Tt=np.array([128.,50.,15.])
hz=np.array([0.55,0.65,0.75,0.85,0.95,1.05]); hmed=np.array([[117,45,13],[126,50,16],[132,51,16],[128,51,15],[101,33,8],[103,33,8]],float)
pz=np.array([1.05,1.15,1.25,1.35]); pmed=np.array([[121,41,11],[126,43,12],[141,52,16],[144,58,19]],float)
def ftab(zc,med): return np.clip((Tt[None,:]/med)**0.8,0.8,1.7)
fh=ftab(hz,hmed); fp=ftab(pz,pmed)
def apply_f(mask,zc,f):
    for c in range(3):
        fc=np.interp(Z[mask],zc,f[:,c]); fc=np.where(Z[mask]<0.5,1.0,fc) if mask is hmask else fc
        atlas[mask,c]=np.clip(atlas[mask,c]*fc,0,255)
hmask=cls('ship_hull'); pmask=cls('ship_panel')
apply_f(hmask,hz,fh); apply_f(pmask,pz,fp)
# padding: nearest valid pixel within 12px
dist,(iy,ix)=ndi.distance_transform_edt(~valid,return_indices=True)
pad=(~valid)&(dist<=14)
atlas[pad]=atlas[iy[pad],ix[pad]]
atlas[(~valid)&(dist>14)]=np.array([120,60,30])
Image.fromarray(np.clip(atlas,0,255).astype(np.uint8)).save(D+'atlas_v36.png'); print('saved')
