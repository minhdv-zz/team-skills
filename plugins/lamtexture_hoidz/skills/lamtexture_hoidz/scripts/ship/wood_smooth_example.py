import numpy as np
from PIL import Image
from scipy import ndimage as ndi
SRC='/home/minhdv/Documents/TextureCraft/ship201/skill_v1/codex_atlas_v32.png'
OUT='/home/minhdv/Documents/TextureCraft/ship201/skill_v1/codex_atlas_v33.png'
a=np.array(Image.open(SRC).convert('RGB')).astype(np.float32)
lab=np.array(Image.open('/tmp/ship_ref_work/labels5/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
cls=np.array(Image.open('/tmp/ship_ref_work/classes5.png').convert('RGB')).astype(int)
wood=(np.abs(cls-np.array([220,40,220])).max(2)<6)&(pid>0)
ids=[i for i in np.unique(pid[wood]) if (wood&(pid==i)).sum()>0.5*(pid==i).sum()]
anyp=pid>0; res=a.copy(); newpix=np.zeros(pid.shape,bool)
MAST=230; MAST_TARGET=np.array([178,98,19],np.float32)
for i in ids:
    m=pid==i
    if m.sum()<400: continue
    ys=np.where(m.any(1))[0]; xs=np.where(m.any(0))[0]
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    mm=m[y0:y1,x0:x1].astype(np.float32); sub=a[y0:y1,x0:x1]
    # smooth in 2D: masked gaussian, wide along v (rows), narrower across, so no grain and no vertical streaks
    sy,sx=60,25
    num=np.stack([ndi.gaussian_filter(sub[...,c]*mm,(sy,sx)) for c in range(3)],-1)
    den=np.maximum(ndi.gaussian_filter(mm,(sy,sx)),1e-3)[...,None]
    new=num/den
    if i==MAST:
        cur=new[mm>0].mean(0); new=new+(MAST_TARGET-cur)
    r=res[y0:y1,x0:x1]; r[mm>0]=new[mm>0]; newpix|=m
    print(i,m.sum(),'mean',a[m].mean(0).round(1),'->',res[m].mean(0).round(1),'L std',a[m].mean(1).std().round(2),'->',res[m].mean(1).std().round(2))
d,(iy,ix)=ndi.distance_transform_edt(~newpix,return_indices=True)
pad=(d>0)&(d<=16)&(~anyp)
res[pad]=res[iy,ix][pad]
Image.fromarray(np.clip(res,0,255).astype(np.uint8)).save(OUT); print('saved',OUT)
