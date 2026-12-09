"""EXAMPLE (paths absolute to the Ship201 job): soft long wood grain on ship_wood pieces after wood_smooth_example.py.
  python wood_grain_example.py <grain 0.035> <edge-darkening 0.06> <out>   (needs atlas v33 = smoothed wood, labels5, classes5)
Grain is noise stretched along the piece (periodic across the piece so the cylinder seam matches), piece bounds are smoothed (jagged UV edges made hard steps), thin pieces get no
edge-darkening, every wood piece is shifted to the main mast colour, and amplitude FADES TO 0 within 100 px of each piece end (`wfade`): the tapered end faces repeat the whole
u range in a few pixels and showed ribs without the fade. It saves a .npy (wood_new.npy / wood_mask.npy): composite those over the CURRENT atlas, do not overwrite newer work."""
import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
grain=float(sys.argv[1]); vol=float(sys.argv[2]); out=sys.argv[3]; seed=7
D='/home/minhdv/Documents/TextureCraft/ship201/skill_v1/'
a=np.array(Image.open(D+'codex_atlas_v33.png').convert('RGB')).astype(np.float32)
lab=np.array(Image.open('/tmp/ship_ref_work/labels5/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
cls=np.array(Image.open('/tmp/ship_ref_work/classes5.png').convert('RGB')).astype(int)
wood=(np.abs(cls-np.array([220,40,220])).max(2)<6)&(pid>0)
ids=[i for i in np.unique(pid[wood]) if (wood&(pid==i)).sum()>0.5*(pid==i).sum() and (pid==i).sum()>10000]
rng=np.random.default_rng(seed); res=a.copy(); newpix=np.zeros(pid.shape,bool); anyp=pid>0
H,W=pid.shape; X=np.arange(W)[None,:].repeat(H,0)
def norm(n): n=n-n.mean(); return n/(n.std()+1e-6)
def smooth_bound(v,ok,sig):
    y=np.arange(len(v)); v=np.interp(y,y[ok],v[ok]); v=ndi.median_filter(v,size=int(sig*2)|1,mode='nearest'); return ndi.gaussian_filter1d(v,sig,mode='nearest')
MASTC=np.array([178,98,19],np.float32)
for i in np.unique(pid[wood]):
    m=pid==i
    if (wood&m).sum()>0.5*m.sum() and m.sum()>150: res[m]+=MASTC-res[m].mean(0); newpix|=m   # every wood piece = main mast colour
for i in ids:
    m=pid==i
    ys=np.where(m.any(1))[0]; y0,y1=ys.min(),ys.max()+1; h=y1-y0
    mm=m[y0:y1]; ok=mm.any(1)
    xl=np.where(mm,X[y0:y1],10**6).min(1).astype(np.float32); xr=np.where(mm,X[y0:y1],-1).max(1).astype(np.float32)
    # robust, smooth piece bounds: no jumps at the jagged edges
    xl=smooth_bound(xl,ok,50); xr=smooth_bound(xr,ok,50)
    wd=float(np.median(xr-xl)); G=max(int(wd/2.2),24)
    s=np.clip((X[y0:y1]-xl[:,None])/np.maximum(xr-xl,1)[:,None],0,0.9999)
    t=np.abs(2*s-1)
    thin=wd<120
    v=vol*(1.0 if not thin else 0.0); g_amp=grain*(1.0 if not thin else 0.4)
    yy=np.arange(h)[:,None]; dist=np.minimum(yy,h-1-yy); wfade=np.clip((dist-20)/80.0,0,1).astype(np.float32)
    f_vol=1-v*wfade*t**2
    def field(sx,sy):
        n=rng.standard_normal((h,G)).astype(np.float32)
        return norm(ndi.gaussian_filter(n,(sy,sx),mode=('nearest','wrap')))
    fine=field(0.9,45); mid=field(2.5,110); broad=field(6,260)
    ridge=np.clip((-fine-1.1)/1.2,0,1)
    f2=1+wfade*(g_amp*(0.45*fine+0.55*mid+0.35*broad)-g_amp*1.6*ridge)
    f_gr=np.take_along_axis(f2,(s*G).astype(int),1)
    f=f_vol*f_gr
    tint=np.stack([f,f,f*(1+0.25*(f-1))],-1)
    sub=res[y0:y1]; sub[mm]=sub[mm]*tint[mm]
    newpix|=m; print(i,'w',round(wd),'vol',v,'f std',f[mm].std().round(3))
d,(iy,ix)=ndi.distance_transform_edt(~newpix,return_indices=True)
pad=(d>0)&(d<=16)&(~anyp); res[pad]=res[iy,ix][pad]
np.save('/tmp/mastfix/wood_new.npy',res.astype(np.float32)); np.save('/tmp/mastfix/wood_mask.npy',np.isin(pid,ids))
