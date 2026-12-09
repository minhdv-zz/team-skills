import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
src,out,amp=sys.argv[1],sys.argv[2],float(sys.argv[3]); AMP_MAST=float(sys.argv[4])
N=2048
a=np.array(Image.open(src).convert('RGB')).astype(np.float32)
lab=np.array(Image.open('labels5/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
cls=np.array(Image.open('classes5.png').convert('RGB')).astype(int)
wood=(np.abs(cls-np.array([220,40,220])).max(2)<6)&(pid>0)
anyp=pid>0
res=a.copy()
ids=[i for i in np.unique(pid[wood]) if (wood&(pid==i)).sum()>0.5*(pid==i).sum()]
print('wood pieces',len(ids))
newpix=np.zeros((N,N),bool)
big=[i for i in ids if (pid==i).sum()>50000]
wid={i:(np.ptp(np.where((pid==i).any(0))[0])) for i in big}; mast=max(wid,key=wid.get); print('big',wid,'mast piece',mast)
for i in ids:
    m=pid==i
    if m.sum()<400: continue
    ys=np.where(m.any(1))[0]; xs=np.where(m.any(0))[0]
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    mm=m[y0:y1,x0:x1].astype(np.float32); sub=a[y0:y1,x0:x1]
    # row profile (low frequency along the piece) ; no horizontal gradient
    w=mm.sum(1)
    prof=(sub*mm[...,None]).sum(1)/np.maximum(w,1)[:,None]
    okr=w>0; prof=np.stack([np.interp(np.arange(len(w)),np.where(okr)[0],prof[okr,c]) for c in range(3)],-1)
    prof=ndi.gaussian_filter1d(prof,140,axis=0,mode='nearest')
    prof=prof*np.array([0.90,0.90,1.0],np.float32)+np.array([0,0,14],np.float32)
    # high frequency grain = pixel - local masked blur
    sg=6
    blur=np.stack([ndi.gaussian_filter(sub[...,c]*mm,sg)/np.maximum(ndi.gaussian_filter(mm,sg),1e-3) for c in range(3)],-1)
    hf=sub-blur
    if i==mast:
        prof=prof*np.array([0.947,0.878,0.856],np.float32); aa=AMP_MAST
    else: aa=amp
    new=prof[:,None,:]+aa*hf
    r=res[y0:y1,x0:x1]; r[mm>0]=new[mm>0]
    newpix|=m
# regenerate the 16 px padding of the processed pieces from their own new pixels
d,(iy,ix)=ndi.distance_transform_edt(~newpix,return_indices=True)
pad=(d>0)&(d<=16)&(~anyp)
res[pad]=res[iy,ix][pad]
Image.fromarray(np.clip(res,0,255).astype(np.uint8)).save(out); print('saved',out)
