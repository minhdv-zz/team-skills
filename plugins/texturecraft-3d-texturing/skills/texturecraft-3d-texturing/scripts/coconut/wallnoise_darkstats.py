import numpy as np,sys,json
from PIL import Image,ImageFilter
part=np.load('/tmp/cp_work/atlas/part.npy')[::-1][1::2,1::2].astype(np.int32)   # raster is v-up; exported PNG is y-down
names=[str(n) for n in np.load('/tmp/cp_work/atlas/names.npy',allow_pickle=True)]
WALL=['Arch soffit','East wall','East wall.001','Facade','Facade.001','Gable','West wall']
def erode(m,n=3):
    m=m.copy()
    for _ in range(n):
        m=m&np.roll(m,1,0)&np.roll(m,-1,0)&np.roll(m,1,1)&np.roll(m,-1,1)
    return m
def lum(f):
    a=np.array(Image.open(f).convert('RGB')).astype(float);return 0.2126*a[...,0]+0.7152*a[...,1]+0.0722*a[...,2],a
def blur(a,s=2.0):
    r=int(3*s);k=np.exp(-0.5*(np.arange(-r,r+1)/s)**2);k/=k.sum()
    p=np.pad(a,r,mode='edge')
    p=sum(k[i]*p[i:i+a.shape[0],:] for i in range(2*r+1))
    return sum(k[i]*p[:,i:i+a.shape[1]] for i in range(2*r+1))
def noise(f,parts=WALL):
    l,a=lum(f);hp=l-blur(l,2.0)
    out={}
    allm=np.zeros(l.shape,bool)
    for p in parts:
        k=erode(part==names.index(p));allm|=k
        if k.sum()>50: out[p]=(float(hp[k].std()),float(l[k].std()),int(k.sum()),float(l[k].mean()))
    out['_ALL']=(float(hp[allm].std()),float(l[allm].std()),int(allm.sum()),float(l[allm].mean()))
    # per-pixel colour-hp (R-B) to see pink/violet noise
    rb=a[...,0]-a[...,2];hp2=rb-blur(rb,2.0);out['_RB_hp']=float(hp2[allm].std())
    return out
if __name__=='__main__':
    for f in sys.argv[1:]:
        o=noise(f);print(f.split('/')[-2] if '/' in f else f,'ALL hp %.2f raw-std %.2f n=%d mean %.1f  RBhp %.2f'%(o['_ALL'][0],o['_ALL'][1],o['_ALL'][2],o['_ALL'][3],o['_RB_hp']))
        for p in WALL:
            if p in o: print('   %-14s hp %.2f std %.2f n=%d mean %.1f'%(p,*o[p]))

def robust(f,parts=WALL):
    l,a=lum(f);hp=l-blur(l,2.0);m=np.zeros(l.shape,bool)
    for p in parts: m|=erode(part==names.index(p))
    h=hp[m];return 1.4826*np.median(np.abs(h-np.median(h))),float(np.percentile(np.abs(h),99)),float(l[m].mean())
