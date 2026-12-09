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
deck_t=tile(W+'codex_work/out3/deck_planks_v3.png',(1.5,1.0),(163,97,49)); deck_t=vary(deck_t,0.060,0.018,11); deck_t=thicken(deck_t,1,3,45)
import json
cx=np.array(Image.open(W+'codex_atlas_v24.png').convert('RGB')).astype(np.float32)
lab2=np.array(Image.open(W+'labels5/piece_labels.png').convert('RGB')).astype(int); pid2=lab2[...,0]+256*lab2[...,1]
m=pid2==183; ys,xs=np.where(m)
dd,_=ndi.distance_transform_edt(~m,return_indices=True); reg=m|((pid2==0)&(dd<=16))
out=cx.copy(); out[reg]=deck_t[reg]                      # SAME swatch, scale (1.5,1.0), tone variation and line weight as the main deck (identical UV density 467.9 px/unit)
y0=ys.max()-66; beam=reg&(np.arange(N)[:,None]>=y0)
trim=np.array((237,132,3),np.float32); yy,xx=np.mgrid[0:N,0:N]; g=np.sin(xx*0.045+yy*0.02)*6
out[beam]=np.clip(trim+g[...,None]*np.array([1.0,0.8,0.2]),0,255)[beam]
edge=reg&(np.abs(np.arange(N)[:,None]-y0)<=1.5); out[edge]=np.array((105,52,12))
hl=reg&(np.arange(N)[:,None]>=y0+3)&(np.arange(N)[:,None]<=y0+9); out[hl]=np.clip(out[hl]*1.06,0,255)
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(W+'codex_atlas_v27.png'); print('platform saved')
