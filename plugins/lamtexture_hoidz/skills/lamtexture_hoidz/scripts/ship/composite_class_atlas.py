import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
N=2048; W='/tmp/ship_ref_work/'; S=W+'codex_work/out/'
lay=np.array(Image.open(W+'codex_in/uv_layout_classes.png').convert('RGB')).astype(int)
COL={'hull':(40,90,220),'panel':(0,200,220),'deck':(40,190,70),'trim':(230,40,40),'wood':(220,40,220),'rope':(240,220,40),'metal':(150,150,150),'window':(255,255,255)}
lab=np.zeros((N,N),np.int32); names=list(COL)
for i,n in enumerate(names,1):
    lab[(np.abs(lay-np.array(COL[n])).sum(2)<12)]=i
dist,(iy,ix)=distance_transform_edt(lab==0,return_indices=True)
lab2=np.where((lab==0)&(dist<=10),lab[iy,ix],lab)       # padding: nearest class within 10 px
def tile(name,scale,gain=None,target=None,rot=0):
    im=Image.open(S+name+'.png').convert('RGB')
    if rot: im=im.rotate(rot,expand=True)
    sz=int(1024*scale); im=im.resize((sz,sz),Image.LANCZOS)
    a=np.array(im).astype(float)
    med=np.median(a.reshape(-1,3),0)
    if target is not None: a=a+(np.array(target)-med)        # shift median to the ref value
    if gain is not None: a=a*np.array(gain)
    a=np.clip(a,0,255)
    reps=int(np.ceil(N/sz))+1
    return np.tile(a,(reps,reps,1))[:N,:N]
T={'trim':tile('trim_orange',0.5,target=(237,132,3)),
   'metal':tile('trim_orange',0.5,target=(237,132,3)),
   'window':tile('trim_orange',0.5,target=(237,132,3)),
   'wood':tile('mast_wood_orange',0.5,target=(229,124,3)),
   'rope':(lambda t:(t*0.55+np.array((239,163,27))*0.45))(tile('rope_gold',0.16,target=(239,163,27))),
   'deck':tile('deck_planks',0.5,target=(127,65,21))}
out=np.full((N,N,3),128.0)
for n,t in T.items():
    out[lab2==names.index(n)+1]=t[lab2==names.index(n)+1]
Image.fromarray(out.astype(np.uint8)).save(W+'codex_atlas_v3.png')
Image.fromarray(out.astype(np.uint8)).resize((1024,1024)).save(W+'codex_atlas_v3_small.png')
print('ok')

