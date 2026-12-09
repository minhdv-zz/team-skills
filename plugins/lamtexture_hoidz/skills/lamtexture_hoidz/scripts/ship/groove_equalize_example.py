import numpy as np, zlib
from PIL import Image
from scipy import ndimage as ndi
from scipy.signal import find_peaks
W='/tmp/ship_ref_work/'; N=2048
v=np.array(Image.open(W+'detail_atlas_v35.png').convert('RGB')).astype(np.float32)
lab=np.array(Image.open(W+'labels5/piece_labels.png').convert('RGB')).astype(int); pid=lab[...,0]+256*lab[...,1]
mk=pid==3; any_=mk.any(1); xl=np.zeros(N); xr=np.zeros(N)
xl[any_]=mk[any_].argmax(1); xr[any_]=N-1-mk[any_][:,::-1].argmax(1)
ys=np.where(any_)[0]; y0,y1=ys.min(),ys.max()
xl=np.interp(np.arange(N),ys,xl[ys]); xr=np.interp(np.arange(N),ys,xr[ys])
yy,xx=np.mgrid[0:N,0:N].astype(np.float32)
s=np.clip((xx-xl[:,None])/np.maximum(xr-xl,8)[:,None],0,1)
L=v.mean(2); m=mk.astype(np.float32)
def hblur(a,sg): return ndi.gaussian_filter1d(a*m,sg,axis=1)/np.maximum(ndi.gaussian_filter1d(m,sg,axis=1),1e-3)
B=hblur(L,7); Bc=np.stack([hblur(v[...,c],7) for c in range(3)],-1)
rel=np.clip((B-L)/np.maximum(B,1),0,0.8); rel[~mk]=0
# ---- 1) groove strength: overall +25% for far view, widened 1 px everywhere, plus the keel compensation of v26
BASE_DEPTH=1.25; BASE_R=1
f=np.clip(1+0.45*np.clip((s-0.25)/0.75,0,1),1,1.5)
relw=ndi.grey_dilation(rel,size=(1,2*BASE_R+1))
for r in (1,2):
    dil=ndi.grey_dilation(rel,size=(1,2*(r+BASE_R)+1)); relw=np.where(f>=1+0.2*r,np.maximum(relw,dil),relw)
dm=BASE_DEPTH+0.9*np.clip((s-0.4)/0.6,0,1)
reln=np.clip(relw*dm,0,0.52); reln=ndi.gaussian_filter1d(reln,0.8,axis=1); w=np.clip(reln/0.12,0,1)*mk
out=v*(1-w[...,None])+(Bc*(1-reln[...,None]))*w[...,None]; out=np.where(mk[...,None],out,v)
# ---- 2) butt joints: track the grooves, number the boards, stagger the joints per board
Ls=ndi.gaussian_filter1d(L,2,axis=1)
mins=[]
for y in range(y0,y1+1,3):
    seg=Ls[y,int(xl[y]):int(xr[y])+1]
    if len(seg)<50: continue
    pk,_=find_peaks(-seg,prominence=4)
    for p in pk: mins.append((y,(p)/(len(seg)-1)))
mins=np.array(mins); hist,edges=np.histogram(mins[:,1],bins=120,range=(0,1)); 
hs=ndi.gaussian_filter1d(hist.astype(float),1.2); print('hist top',np.round(np.sort(hs)[-12:]).tolist()); pks,_=find_peaks(hs,height=hs.max()*0.10,distance=5,prominence=hs.max()*0.05)
peaks=(edges[pks]+edges[pks+1])/2; print('groove peaks (fraction across):',np.round(peaks,3))
tracks=[]
for pk in peaks:
    t=np.full(N,np.nan)
    for y in range(y0,y1+1):
        seg=Ls[y,int(xl[y]):int(xr[y])+1]; n=len(seg)
        if n<50: continue
        a=max(int((pk-0.05)*(n-1)),0); b=min(int((pk+0.05)*(n-1)),n-1)
        j=a+int(np.argmin(seg[a:b+1])); 
        if seg[j]<np.median(seg)*0.93: t[y]=j/(n-1)
    ok=~np.isnan(t); t=np.interp(np.arange(N),np.where(ok)[0],t[ok]); tracks.append(ndi.gaussian_filter1d(t,12))
tracks=np.array(tracks)                                 # K x N
board=np.zeros((N,N),np.int32)
for k in range(len(tracks)): board+= (s>tracks[k][:,None]).astype(np.int32)
K=len(tracks)+1; print('boards across:',K)
z=np.load(W+'hull_posmap.npz'); pos=z['pos']; pm=z['mask']&mk
d_,(iy,ix)=ndi.distance_transform_edt(~pm,return_indices=True); wy=pos[...,1][iy,ix]
wys=ndi.gaussian_filter(wy,6); gy,gx=np.gradient(wys); gmag=np.maximum(np.hypot(gx,gy),1e-5)
ymin=float(wy[pm].min()); ymax=float(wy[pm].max())
dark=np.zeros((N,N),np.float32); light=np.zeros((N,N),np.float32); tone=np.ones((N,N),np.float32)
for b in range(K):
    h1=(zlib.crc32(('o%d'%b).encode())%1000)/1000.0; h2=(zlib.crc32(('l%d'%b).encode())%1000)/1000.0
    Lb=0.85+0.45*h2; off=h1*Lb; yj=ymin+off-Lb
    inb=(board==b)&mk; k=0
    while yj<ymax+Lb:
        # tone step: the board segment that starts at this joint gets its own luminance (+-5%)
        sg=(zlib.crc32(('t%d_%d'%(b,k)).encode())%1000)/1000.0; k+=1
        seg=inb&(wys>=yj)&(wys<yj+Lb); tone[seg]=0.95+0.10*sg
        d=(wys-yj)/gmag                                       # signed distance to the joint in UV px
        near=inb&(np.abs(d)<8)
        core=np.clip(1-(np.abs(d)-0.7)/1.0,0,1)               # ~2 px gap
        shadow=np.where(d>0,np.exp(-np.clip(d,0,8)/2.4),0)   # soft shadow falling on the next segment
        hi=np.where(d<0,np.exp(-np.clip(-d-0.8,0,8)/1.2),0)*(np.abs(d)>0.8)   # faint highlight on the edge before the gap
        dark[near]=np.maximum(dark[near],(0.30*core+0.10*shadow)[near]); light[near]=np.maximum(light[near],(0.05*hi)[near])
        yj+=Lb
out=out*tone[...,None]
out=out*(1-dark[...,None])*(1+light[...,None])
jw=np.zeros((N,N),np.float32)
# keep joints away from the groove lines themselves (they meet them) and tone them like the grooves but lighter
jw=ndi.gaussian_filter(jw,0.7)*mk

Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(W+'detail_atlas_v53.png'); print('saved; joint px',int((jw>0.3).sum()))
