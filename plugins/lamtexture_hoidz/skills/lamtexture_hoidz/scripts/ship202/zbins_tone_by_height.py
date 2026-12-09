import numpy as np
from PIL import Image
D='/home/minhdv/Documents/TextureCraft/ship202/'
P=np.load(D+'posmap_all.npz'); pos=P['pos']; pid=P['pid']; nrm=P['nrm']; names=list(P['names'])
im=np.array(Image.open(D+'chk_cmp/mesh_M_ship_202_baseColor.png').convert('RGB')).astype(float)
Y=pos[...,1]; Z=pos[...,2]
side=(pid==names.index('ship_hull'))&(np.abs(nrm[...,0])>0.5)&(Y<1.0)
print('HULL side (Y<1) by z:')
for z0 in np.arange(0.1,1.1,0.1):
    m=side&(Z>=z0)&(Z<z0+0.1)
    if m.sum()>200: print(round(z0,1),'n',int(m.sum()),'med',np.median(im[m],0).astype(int),'p10',np.percentile(im[m].mean(1),10).astype(int),'p90',np.percentile(im[m].mean(1),90).astype(int))
pan=(pid==names.index('ship_panel'))&(np.abs(nrm[...,0])>0.5)
print('PANEL side by z:')
for z0 in np.arange(1.0,1.5,0.1):
    m=pan&(Z>=z0)&(Z<z0+0.1)
    if m.sum()>100: print(round(z0,1),'n',int(m.sum()),'med',np.median(im[m],0).astype(int),'p10',np.percentile(im[m].mean(1),10).astype(int),'p90',np.percentile(im[m].mean(1),90).astype(int))
