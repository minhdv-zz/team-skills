import numpy as np, zlib
from PIL import Image
from scipy import ndimage as ndi
from scipy.signal import find_peaks
W='/tmp/ship_ref_work/'; import sys
N=2048
OUTNAME=sys.argv[1]; PERP=float(sys.argv[2]); DEPTH=float(sys.argv[3]); LMIN,LMAX=1.05,1.6; EDGE=0.25; NJ=12; TONE=0.04; WSC=float(sys.argv[4])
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
# ---- measure the horizontal groove profile (to copy it for the joints)
gr=(reln>0.10)&mk
nl,nn=ndi.label(mk&~ndi.binary_dilation(gr,iterations=1))
sz=ndi.sum(np.ones_like(nl),nl,range(1,nn+1)); big=[i+1 for i in np.argsort(-sz)[:12] if sz[i-0]>20000 or True]
big=[i+1 for i in range(nn) if sz[i]>20000]
cx=lambda i: np.where(nl==i)[1].mean()
big=sorted(big,key=cx); K=len(big); print('boards (components):',K,[int(sz[i-1]) for i in big])
# profile of luminance vs blurred base around groove centres
Lo=out.mean(2); Bo=hblur(Lo,9)
prof=[]; pk_=[]
for r in range(y0+60,y1-60,7):
    xs_=np.where(gr[r])[0]
    if len(xs_)==0: continue
    # groove centres = cluster means
    cl=np.split(xs_,np.where(np.diff(xs_)>3)[0]+1)
    for c in cl:
        x=int(c.mean())
        if x<14 or x>N-15 or not mk[r,x-12:x+13].all(): continue
        p=(Lo[r,x-12:x+13]-Bo[r,x-12:x+13])/np.maximum(Bo[r,x-12:x+13],1); prof.append(p)
prof=np.array(prof); mp=prof.mean(0); print('mean groove profile (x-12..x+12, % of base):',np.round(mp*100,1).tolist())
np.save('groove_profile.npy',mp)
# ---- boards = the real components between the grooves; groove pixels go to the nearest board
lab_=np.zeros((N,N),np.int32)
for k,i in enumerate(big): lab_[nl==i]=k+1
dl,(ly,lx)=ndi.distance_transform_edt(lab_==0,return_indices=True)
board=(lab_[ly,lx]-1).astype(np.int32); board[~mk]=-1
z=np.load(W+'hull_posmap.npz'); pos=z['pos']; pm=z['mask']&mk
d_,(iy,ix)=ndi.distance_transform_edt(~pm,return_indices=True); wy=pos[...,1][iy,ix]; wz=pos[...,2][iy,ix]
wys=ndi.gaussian_filter(wy,6); wzs=ndi.gaussian_filter(wz,6)
ymin=float(wy[pm].min()); ymax=float(wy[pm].max()); rows=np.arange(N)
M=np.zeros((N,N),np.float32); WZC=np.zeros((N,N),np.float32)
for b in range(K):
    sel=(board==b); cxr=np.zeros(N); okc=np.zeros(N,bool)
    for r in range(y0,y1+1):
        xs_=np.where(lab_[r]==b+1)[0]
        if len(xs_): cxr[r]=xs_.mean(); okc[r]=True
    cxr=np.interp(rows,rows[okc],cxr[okc]); xc=np.clip(cxr.round().astype(int),0,N-1)
    yc=wys[rows,xc]; zc=wzs[rows,xc]
    zcs=ndi.gaussian_filter1d(zc,25)
    dzr=ndi.gaussian_filter1d(zc,25,order=1); dyr=ndi.gaussian_filter1d(yc,25,order=1)
    dyr=np.where(np.abs(dyr)<1e-4,-1e-4,dyr); m=np.clip(dzr/dyr,-1.5,1.5); m[:y0+10]=m[y0+10]; m[y1-10:]=m[y1-10]
    M[sel]=np.broadcast_to(m[:,None],(N,N))[sel]; WZC[sel]=np.broadcast_to(zcs[:,None],(N,N))[sel]
F=wys+M*(wzs-WZC)*PERP
Fs=ndi.gaussian_filter(F,3); gy,gx=np.gradient(Fs); gmag=np.maximum(np.hypot(gx,gy),1e-5)
tone=np.ones((N,N),np.float32); prof_f=np.zeros((N,N),np.float32)
def place(seed):
    rng=np.random.RandomState(seed); res=[]
    for b in range(K):
        Lb=rng.uniform(LMIN,LMAX); off=rng.uniform(0,Lb); yj=ymin+off-Lb; js=[]
        while yj<ymax+Lb:
            if ymin+EDGE<yj<ymax-EDGE: js.append(yj)
            yj+=Lb
        res.append((Lb,off,js if b<K-1 else []))
    return res
def score(res):
    g=9
    for b in range(K-1):
        for a_ in res[b][2]:
            for c_ in res[b+1][2]: g=min(g,abs(a_-c_))
    for b in range(K-2):
        for a_ in res[b][2]:
            for c_ in res[b+2][2]: g=min(g,abs(a_-c_)*1.15)
    n=sum(len(r[2]) for r in res)
    if any(abs(j)<0.33 for r in res[:3] for j in r[2]): g-=5
    return g-0.005*abs(n-NJ)
best=max(range(20000),key=lambda sd:score(place(sd))); res=place(best); print('seed',best,'score',round(score(res),3))
for b,(Lb,off,js) in enumerate(res): print(b,round(Lb,2),[round(j,2) for j in js])
# groove profile (t = px offset, centre = darkest sample) tapered to 0 outside +-11 px
mp=np.load('groove_profile.npy'); c0=int(np.argmin(mp)); tt=np.arange(len(mp))-c0
win=np.clip((12-np.abs(tt))/4,0,1); pj=mp*win*DEPTH
ts=np.arange(-12,13)-0.0
for b in range(K):
    Lb,off,js=res[b]; inb=(board==b)&mk
    for k,yj in enumerate(sorted(js+[ymin+off-Lb])):
        sg=(zlib.crc32(('t%d_%d'%(b,k)).encode())%1000)/1000.0
        seg=inb&(Fs>=yj)&(Fs<yj+Lb); tone[seg]=1-TONE+2*TONE*sg
        if not (ymin+EDGE<yj<ymax-EDGE): continue
        t=-(Fs-yj)/gmag*WSC                      # +t side gets the stronger lip like +x on the grooves
        near=inb&(np.abs(t)<12)
        val=np.interp(t[near],tt,pj,left=0,right=0)
        prof_f[near]=np.where(np.abs(val)>np.abs(prof_f[near]),val,prof_f[near])
wg=1-np.clip(reln/0.25,0,1)                  # do not double-darken where the joint meets a groove
out2=out*tone[...,None]*(1+prof_f*wg)[...,None]
Image.fromarray(np.clip(out2,0,255).astype(np.uint8)).save(OUTNAME); print('saved')
