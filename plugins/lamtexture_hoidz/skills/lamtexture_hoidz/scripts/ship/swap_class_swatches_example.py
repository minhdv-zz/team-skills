import numpy as np, json
from PIL import Image
from scipy import ndimage as ndi
W='/tmp/ship_ref_work/'; N=2048; PAD=16
lay=np.array(Image.open(W+'codex_in/uv_layout_classes.png').convert('RGB')).astype(int)
lab=np.array(Image.open(W+'labels5/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
info=json.load(open(W+'labels5/pieces.json'))
def cls(c): return (np.abs(lay-np.array(c)).sum(2)<12)
v35=np.array(Image.open(W+'detail_atlas_v35.png').convert('RGB')).astype(np.float32)
cx=np.array(Image.open(W+'codex_atlas_v8.png').convert('RGB')).astype(np.float32)
def tile(path,scale,target):
    sx,sy=scale if isinstance(scale,tuple) else (scale,scale)      # sx = across the boards (their width), sy = along them
    t=np.array(Image.open(path).convert('RGB').resize((int(1024*sx),int(1024*sy)),Image.LANCZOS)).astype(np.float32)
    print(path.split('/')[-1],'median before',np.median(t.reshape(-1,3),0).round()); t=np.clip(t+(np.array(target)-np.median(t.reshape(-1,3),0)),0,255)
    return np.tile(t,(int(np.ceil(N/t.shape[0]))+1,int(np.ceil(N/t.shape[1]))+1,1))[:N,:N]
import zlib
def vary(t,lsig,hsig,seed):
    """per-board tone: label the light pixels between the seams (on the full tiled array so boards stay continuous across tile repeats), random luminance + warm/cool shift per board"""
    lum=t.mean(2); med=np.median(lum); mask=lum>0.78*med
    mask=ndi.binary_opening(mask,iterations=1)
    lb,n=ndi.label(mask); print('boards/segments',n)
    ys,xs=ndi.center_of_mass(mask,lb,range(1,n+1)) if False else (None,None)
    rng=np.random.RandomState(seed); L=np.clip(1+rng.normal(0,lsig,n+1),0.88,1.14); H=np.clip(rng.normal(0,1,n+1),-1.6,1.6)
    d,(iy,ix)=ndi.distance_transform_edt(lb==0,return_indices=True); near=lb[iy,ix]
    f=L[near]; h=H[near]
    out=t*f[...,None]
    out[...,0]*=1+hsig*h; out[...,2]*=1-2.2*hsig*h          # warmer (more orange) <-> cooler (more brown)
    out=out+(np.median(t.reshape(-1,3),0)-np.median(out.reshape(-1,3),0))   # keep the measured median
    return np.clip(out,0,255)
def thicken(t,r_line,r_dot,dot_area,soft=0.8):
    """make seams, butt joints and nails heavier: dark pixels (< 0.62 x median luminance) are dilated; small blobs (nails) more than long lines"""
    lum=t.mean(2); med=np.median(lum); dark=lum<0.62*med
    lb,n=ndi.label(dark); area=ndi.sum(dark,lb,range(1,n+1)); small=np.isin(lb,1+np.where(area<dot_area)[0])
    line=dark&~small; dots=small
    big=ndi.binary_dilation(line,iterations=r_line)|ndi.binary_dilation(dots,iterations=r_dot)
    m=ndi.gaussian_filter(big.astype(np.float32),soft)[...,None]
    dc=np.median(t[dark],0)*1.0                       # slightly darker than the existing seam colour
    print('thicken: dark px %.1f%% -> %.1f%%, blobs(nails) %d'%(100*dark.mean(),100*big.mean(),int((area<dot_area).sum())))
    return np.clip(t*(1-m)+dc*m,0,255)
hull_t=tile(W+'codex_work/out3/hull_planks_v2.png',(2.25,1.5),(118,56,18)); hull_t=vary(hull_t,0.050,0.014,7); hull_t=thicken(hull_t,1,2,45); hull_tr=np.rot90(hull_t)    # rot90 for pieces whose planks run along x
deck_t=tile(W+'codex_work/out3/deck_planks_v3.png',(1.5,1.0),(163,97,49)); deck_t=vary(deck_t,0.060,0.018,11); deck_t=thicken(deck_t,1,3,45)
R,G,B=v35[...,0],v35[...,1],v35[...,2]; orange=(R>170)&(G>80)&(B<100)&(R-B>110)
wood_cls=cls((40,90,220))|cls((0,200,220))
g=v35.mean(2); out=v35.copy(); done=0
hull_only=cls((40,90,220)); lh,nh=ndi.label(hull_only); szh=ndi.sum(hull_only,lh,range(1,nh+1)); main_mask=lh==(1+int(np.argmax(szh)))
main_pid=int(np.bincount(pid[main_mask]).argmax()); print('main hull piece id',main_pid)
SMOOTH=45
def warped_main(mk,nb=5,tile_period_v=1536,board_px=2304/28.0):
    """lay the tile in REAL 3D distances: across = arc length along each UV row (from the sheer), along = world y; boards parallel to the sheer, even width"""
    z=np.load(W+'hull_posmap.npz'); pos=z['pos']; pm=z['mask']&mk
    H,Wd=mk.shape; any_=mk.any(1); xl=np.zeros(H,int); xr=np.zeros(H,int)
    xl[any_]=mk[any_].argmax(1); xr[any_]=Wd-1-mk[any_][:,::-1].argmax(1)
    ys=np.where(any_)[0]
    a=np.zeros((H,Wd),np.float32); tot=np.zeros(H); step_l=np.zeros(H); step_r=np.zeros(H)
    for y in ys:
        xs=np.arange(xl[y],xr[y]+1); P=pos[y,xs]; d=np.linalg.norm(np.diff(P,axis=0),axis=1); d[~(pm[y,xs][1:]&pm[y,xs][:-1])]=0
        c=np.concatenate([[0],np.cumsum(d)]); a[y,xs]=c; tot[y]=c[-1]
        step_l[y]=d[:10].mean() if len(d)>10 else 0; step_r[y]=d[-10:].mean() if len(d)>10 else 0
    Amean=tot[ys].mean(); kA=nb*board_px/Amean; print('hull arc across %.3f units (mean), board %.3f units'%(Amean,Amean/nb))
    yy,xx=np.mgrid[0:H,0:Wd]
    xlr=xl[:,None]; xrr=xr[:,None]
    aa=np.where(xx<xlr,-(xlr-xx)*step_l[:,None],np.where(xx>xrr,tot[:,None]+(xx-xrr)*step_r[:,None],a))
    aa=ndi.gaussian_filter(aa.astype(np.float32),SMOOTH,mode='nearest')      # smooth the across coordinate: no kinks where the low-poly hull facets meet
    # along coordinate: world y of the nearest valid pixel
    d_,(iy,ix)=ndi.distance_transform_edt(~pm,return_indices=True); wy=ndi.gaussian_filter(pos[...,1][iy,ix],SMOOTH*0.6,mode='nearest')
    u=aa*kA; v=np.mod((wy+10.0)*kA,tile_period_v)
    outw=np.stack([ndi.map_coordinates(hull_t[...,c],[v.astype(np.float32),u.astype(np.float32)],order=1,mode='grid-wrap') for c in range(3)],-1)
    return outw

for p,m in info.items():
    p=int(p); mk=pid==p
    if mk.sum()<2000: continue
    cl=m['classes']
    if not (set(cl)<= {'hull','panel'} or ('panel' in cl and 'trim' in cl)): continue
    if float((orange&mk).sum())/mk.sum()>0.4: continue                    # orange strips stay as they are
    # groove direction of the existing wood: strong change along y => planks run along x
    gy=np.abs(np.diff(g,axis=0))[mk[:-1]&mk[1:]].mean(); gx=np.abs(np.diff(g,axis=1))[mk[:,:-1]&mk[:,1:]].mean()
    horiz=gy>gx*1.25; T=hull_tr if horiz else hull_t
    if p==main_pid: T=warped_main(mk)
    # keep the baked large-scale shading of the old atlas: smooth luminance / piece median
    sm=ndi.gaussian_filter(np.where(mk,g,np.nan_to_num(g[mk].mean())),25); med=np.median(g[mk]); shade=np.clip(sm/ (med+1e-6),0.6,1.4)
    d,(iy,ix)=ndi.distance_transform_edt(~mk,return_indices=True); reg=mk|((pid==0)&(d<=PAD))
    new=T*shade[...,None]; out[reg]=new[reg]; done+=1; print('piece',p,cl,'planks along', 'x' if horiz else 'y')
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(W+'detail_atlas_v48.png'); print('hull/panel pieces replaced',done)
# deck
deck=cls((40,190,70)); ld,nd=ndi.label(deck); sizes=ndi.sum(deck,ld,range(1,nd+1)); main=ld==(1+int(np.argmax(sizes)))
d,_=ndi.distance_transform_edt(~main,return_indices=True); reg=main|((pid==0)&(d<=PAD)); cx[reg]=deck_t[reg]
Image.fromarray(np.clip(cx,0,255).astype(np.uint8)).save(W+'codex_atlas_v22.png'); print('deck replaced')
