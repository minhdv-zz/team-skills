import numpy as np
from PIL import Image
from scipy import ndimage as ndi
W='/tmp/ship_ref_work/'; N=2048; PAD=16
v28=np.array(Image.open('/media/minhdv/Local Disk/AI/Ship/texture_ship201/detail_atlas_v28.png').convert('RGB')).astype(np.float32)
lay=np.array(Image.open(W+'codex_in/uv_layout_classes.png').convert('RGB')).astype(int)
lab=np.array(Image.open(W+'labels/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
def cls(c): return (np.abs(lay-np.array(c)).sum(2)<12)
R,G,B=v28[...,0],v28[...,1],v28[...,2]
orange=ndi.binary_dilation((R>170)&(G>80)&(B<100)&(R-B>110),iterations=3)
out=v28.copy()
def dir_fill(good,bad,src):
    """fill bad pixels from the nearest good pixel ALONG the groove direction (rows for horizontal grooves, columns for vertical)"""
    g=src.mean(2); gy=np.abs(np.diff(g,axis=0))[:-0 or None]; gx=np.abs(np.diff(g,axis=1))
    gy=gy[good[:-1]&good[1:]].mean() if (good[:-1]&good[1:]).any() else 0
    gx=gx[good[:,:-1]&good[:,1:]].mean() if (good[:,:-1]&good[:,1:]).any() else 0
    horiz=gy>gx*1.25                         # strong change along y = horizontal grooves
    samp=(1e4,1) if horiz else (1,1e4)
    d,(iy,ix)=ndi.distance_transform_edt(~good,sampling=samp,return_indices=True)
    return src[iy,ix],('rows' if horiz else 'cols')
for name,col in [('hull',(40,90,220)),('panel',(0,200,220)),('deck',(40,190,70))]:
    m=cls(col); lb,n=ndi.label(m)
    for c in range(1,n+1):
        isl=lb==c; px=int(isl.sum())
        if px<300: continue
        fr=float((orange&isl).sum())/px
        reg=ndi.binary_dilation(isl,iterations=8)
        if 0.003<fr<0.5:
            good=isl&~orange; bad=reg&orange
            fill,mode=dir_fill(good,bad,v28); out[bad]=fill[bad]; print(name,c,'cleaned',int(bad.sum()),'fill',mode)
# pieces 5 and 8: pure orange from the Codex trim swatch
t=np.array(Image.open(W+'codex_work/out/trim_orange.png').convert('RGB').resize((512,512),Image.LANCZOS)).astype(np.float32)
t=t+(np.array((237,132,3))-np.median(t.reshape(-1,3),0)); t=np.tile(t,(5,5,1))[:N,:N]
for p in (5,8): m=pid==p; out[m]=t[m]
# the two welded trapezoids (trim part of pieces 43 and 46) -> wood continued from the panel part of the same piece
trim=cls((230,40,40))
for p,how in ((43,'mirror'),(46,'row')):
    m=pid==p; T=m&trim; P=m&~trim
    if how=='mirror':
        seam=int(np.where(T)[0].max()); yy,xx=np.where(T); out[yy,xx]=out[np.clip(2*seam-yy,0,N-1),xx]
    else:
        d,(iy,ix)=ndi.distance_transform_edt(~P,sampling=(1e4,1),return_indices=True); out[T]=out[iy,ix][T]
    print('welded piece',p,how,int(T.sum()))
gray=(np.abs(out-128).max(2)<=4)&(pid>0)
cnt=0
for p in np.unique(pid[gray]):
    m=pid==p; bad=m&gray; good=m&~gray
    if bad.sum()==0 or good.sum()<50: continue
    d,(iy,ix)=ndi.distance_transform_edt(~good,return_indices=True); out[bad]=out[iy,ix][bad]; cnt+=int(bad.sum())
print('gray px fixed inside pieces',cnt)
# edge padding: grow every piece's own edge colour PAD px into the background
d,(iy,ix)=ndi.distance_transform_edt(pid==0,return_indices=True)
padm=(pid==0)&(d<=PAD); out[padm]=out[iy,ix][padm]
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(W+'detail_atlas_v35.png')
# ---- Codex atlas v7: L-band deck piece that was orange in v28 -> trim swatch; padding PAD
cx=np.array(Image.open(W+'codex_atlas_v6.png').convert('RGB')).astype(np.float32)
deck=cls((40,190,70)); ld,nd=ndi.label(deck)
for c in range(1,nd+1):
    isl=ld==c
    if isl.sum()>300 and float((orange&isl).sum())/isl.sum()>0.6:
        cx[isl]=t[isl]; print('deck piece',c,'-> trim swatch',int(isl.sum()))
valid=np.zeros((N,N),bool)
for col in [(230,40,40),(220,40,220),(240,220,40),(150,150,150),(255,255,255),(40,190,70)]: valid|=cls(col)
d,(iy,ix)=ndi.distance_transform_edt(~valid,return_indices=True)
padm=(~valid)&(pid==0)&(d<=PAD); cx[padm]=cx[iy,ix][padm]
Image.fromarray(np.clip(cx,0,255).astype(np.uint8)).save(W+'codex_atlas_v7.png'); print('saved')
