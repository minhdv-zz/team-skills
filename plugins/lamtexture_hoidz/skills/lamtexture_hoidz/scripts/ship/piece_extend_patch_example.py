"""EXAMPLE (Ship201 stern piece 9): a piece whose real content is a darker patch plus a lighter 'filled' outside: take the patch rows, extend each row to the piece edge along the row
(median-filtered right edge of the patch), then keep 40% of the board-to-board tone variation. Later steps in the same job: tone step inside a board fixed by lifting rows 1224-1266
(ratio of the upper to the lower part), groove cross-sections replaced with groove_profile_transfer.py. Hard-coded ids/rows: edit."""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
D='/home/minhdv/Documents/TextureCraft/ship201/skill_v1/'
A=np.array(Image.open(D+'detail_atlas_v55c.png').convert('RGB')).astype(np.float32)
lab=np.array(Image.open('/tmp/ship_ref_work/labels5/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
m=pid==9; anyp=pid>0
L=A.mean(2); Lc=ndi.grey_closing(L,size=(9,1)); thr=65.96
patch=ndi.binary_opening((Lc<thr)&m,iterations=3)&m
patch=ndi.binary_closing(patch,structure=np.ones((21,21)),iterations=1)&m
patch=ndi.binary_fill_holes(patch)
ys=np.where(m.any(1))[0]
xr=np.full(pid.shape[0],-1.0); wid=np.zeros(pid.shape[0])
for y in ys:
    px=np.where(patch[y])[0]
    if len(px)>=30: xr[y]=px.max(); wid[y]=len(px)
ok=xr>0; y_ok=np.where(ok)[0]; print('patch rows',y_ok.min(),y_ok.max(),ok.sum())
xr_f=np.interp(np.arange(len(xr)),y_ok,xr[y_ok]); xr_s=ndi.median_filter(xr_f,size=41,mode='nearest'); xr_s=ndi.gaussian_filter1d(xr_s,6,mode='nearest')
res=A.copy()
for y in ys:
    yy=y if ok[y] else y_ok[np.abs(y_ok-y).argmin()]
    x1=int(xr_s[yy]); src=A[yy,x1-18:x1-5].mean(0)
    cols=np.where(m[y])[0]
    if ok[y]: ext=cols[cols>x1-4]
    else: ext=cols
    res[y,ext]=src
# soften the start of the extension (6 px) only
seam=np.zeros_like(m)
for y in ys:
    x1=int(xr_s[y if ok[y] else y_ok[np.abs(y_ok-y).argmin()]]); seam[y,x1-6:x1+4]=True
seam&=m&ok[:,None]
bl=ndi.gaussian_filter(res,(0,2.5,0)); res[seam]=bl[seam]
m85=pid==85; pm=A[patch].mean(0); res[m85]=res[m85]*(pm/A[m85].mean(0))
new=m|m85
d,(iy,ix)=ndi.distance_transform_edt(~new,return_indices=True)
pad=(d>0)&(d<=16)&(~anyp); res[pad]=res[iy,ix][pad]
Image.fromarray(np.clip(res,0,255).astype(np.uint8)).save(D+'detail_atlas_v56.png')
B=np.clip(res,0,255).astype(np.uint8).copy(); B[~(m|m85)]=(60,60,60)
Image.fromarray(B[900:1400,1300:1560]).resize((520,1000)).save('p9_new.png')
# --- even out board-to-board tone inside the piece (keep 40% of the variation, grooves untouched)
R=res.copy()
Lr=np.array([ (ndi.grey_closing(R[y,m[y]].mean(1),size=9)).mean() if m[y].any() else 0 for y in range(R.shape[0])])
yy=np.where(m.any(1))[0]; lo,hi=yy.min(),yy.max()
seg=Lr[lo:hi+1]; sm=ndi.median_filter(seg,size=161,mode='nearest')
tgt=0.4*seg+0.6*sm; f=ndi.gaussian_filter1d(tgt/np.maximum(seg,1),3,mode='nearest')
for y in range(lo,hi+1):
    if m[y].any(): R[y,m[y]]*=f[y-lo]
res=R
d,(iy,ix)=ndi.distance_transform_edt(~new,return_indices=True)
pad=(d>0)&(d<=16)&(~anyp); res[pad]=res[iy,ix][pad]
Image.fromarray(np.clip(res,0,255).astype(np.uint8)).save(D+'detail_atlas_v56.png')
B=np.clip(res,0,255).astype(np.uint8).copy(); B[~(m|m85)]=(60,60,60)
Image.fromarray(B[900:1400,1300:1560]).resize((520,1000)).save('p9_new.png')
