import numpy as np
from PIL import Image
from scipy import ndimage as ndi
W='/tmp/ship_ref_work/'; N=2048
atlas=np.array(Image.open(W+'codex_atlas_v5.png').convert('RGB')).astype(np.float32)
v32=np.array(Image.open(W+'detail_atlas_v32.png').convert('RGB')).astype(np.float32)
lay=np.array(Image.open(W+'codex_in/uv_layout_classes.png').convert('RGB')).astype(int)
trim=(np.abs(lay-np.array((230,40,40))).sum(2)<12); panel=(np.abs(lay-np.array((0,200,220))).sum(2)<12)
anyc=(np.abs(lay).sum(2)>30)
tl,_=ndi.label(trim); pl,_=ndi.label(panel)
# island 2: bbox x 1150-1503, px y 576-729 ; trim component near its left end, panel component right of it
ct=tl[650,1190]; cp=pl[650,1350]; print('trim comp',ct,'panel comp',cp)
T=tl==ct; P=pl==cp; print('px',int(T.sum()),int(P.sum()))
d,(iy,ix)=ndi.distance_transform_edt(~P,return_indices=True)     # nearest wood pixel of the same piece
reg=T|((~T)&(d<=0)&False)
padd,(piy,pix)=ndi.distance_transform_edt(~T,return_indices=True)
pad=(~T)&(padd<=10)&(~anyc)
fill=T|pad
out=atlas.copy()
src=v32[iy,ix]
out[fill]=src[fill]
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(W+'codex_atlas_v6.png'); print('saved')
