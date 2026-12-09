"""EXAMPLE (Ship201 detail atlas, pieces 5,6,7,8,10 = plain orange strips painted into hull-class UV pieces): replace a 10 px band along the piece edge (and any dark pixel in the core)
with the nearest clean interior pixel, regenerate the 16 px pad. Fixes brown fringes/ghosts that showed next to the stern strip. Pieces and file names are hard-coded: edit."""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
D='/home/minhdv/Documents/TextureCraft/ship201/skill_v1/'
A=np.array(Image.open(D+'detail_atlas_v58.png').convert('RGB')).astype(np.float32)
lab=np.array(Image.open('/tmp/ship_ref_work/labels5/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
anyp=pid>0; res=A.copy(); changed=np.zeros(pid.shape,bool)
for i in (5,6,7,8,10):
    m=pid==i
    core=ndi.binary_erosion(m,iterations=10)
    # also drop any dark pixel inside the core (soft remnants)
    L=A[...,0]
    core&=(L>np.percentile(L[core],5)-6)
    d,(iy,ix)=ndi.distance_transform_edt(~core,return_indices=True)
    band=m&~core
    res[band]=A[iy,ix][band]; changed|=m
    print(i,'band px',band.sum(),'of',m.sum())
d,(iy,ix)=ndi.distance_transform_edt(~changed,return_indices=True)
pad=(d>0)&(d<=16)&(~anyp); res[pad]=res[iy,ix][pad]
Image.fromarray(np.clip(res,0,255).astype(np.uint8)).save(D+'detail_atlas_v59.png')
