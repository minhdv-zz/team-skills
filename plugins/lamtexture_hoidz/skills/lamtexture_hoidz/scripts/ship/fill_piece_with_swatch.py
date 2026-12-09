import numpy as np, json
from PIL import Image
from scipy import ndimage as ndi
W='/tmp/ship_ref_work/'; N=2048
base=np.array(Image.open(W+'detail_atlas_v32.png').convert('RGB')).astype(np.float32)
lab=np.array(Image.open(W+'labels/piece_labels.png').convert('RGB')).astype(int); ids=lab[...,0]+256*lab[...,1]
im=Image.open(W+'codex_work/out/trim_orange.png').convert('RGB').resize((512,512),Image.LANCZOS)
a=np.array(im).astype(np.float32); a=a+(np.array((237,132,3))-np.median(a.reshape(-1,3),0)); t=np.tile(a,(5,5,1))[:N,:N]
out=base.copy()
for pid in (5,8):
    m=ids==pid; d,_=ndi.distance_transform_edt(~m,return_indices=True)
    pad=(~m)&(d<=10)&(ids==0)
    out[m|pad]=t[m|pad]; print('piece',pid,'px',int(m.sum()))
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(W+'detail_atlas_v33.png')
