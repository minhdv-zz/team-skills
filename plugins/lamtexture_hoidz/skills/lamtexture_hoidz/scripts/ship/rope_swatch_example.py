import numpy as np
from PIL import Image
from scipy import ndimage as ndi
W='/tmp/ship_ref_work/'; N=2048; PAD=16
cx=np.array(Image.open(W+'codex_atlas_v23.png').convert('RGB')).astype(np.float32)
lay=np.array(Image.open(W+'codex_in/uv_layout_classes.png').convert('RGB')).astype(int)
lab=np.array(Image.open(W+'labels5/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
rope=(np.abs(lay-np.array((240,220,40))).sum(2)<12)
SCALE=0.09; TARGET=(176,118,38); MIX=0.85; CONTRAST=1.30
t=np.array(Image.open(W+'codex_work/out/rope_gold.png').convert('RGB').resize((int(1024*SCALE),)*2,Image.LANCZOS)).astype(np.float32)
t=t+(np.array(TARGET)-np.median(t.reshape(-1,3),0)); t=np.array(TARGET)+(t-np.array(TARGET))*CONTRAST
tile=np.tile(t,(int(np.ceil(N/t.shape[0]))+1,)*2+(1,))[:N,:N]
flat=np.array(TARGET,np.float32)
new=tile*MIX+flat*(1-MIX)
d,_=ndi.distance_transform_edt(~rope,return_indices=True)
reg=rope|((pid==0)&(d<=PAD))
cx[reg]=new[reg]
Image.fromarray(np.clip(cx,0,255).astype(np.uint8)).save(W+'codex_atlas_v24.png'); print('rope px',int(rope.sum()),'saved')
