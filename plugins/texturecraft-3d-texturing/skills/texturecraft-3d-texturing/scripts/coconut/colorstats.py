import numpy as np,sys
from PIL import Image
def load(f): return np.array(Image.open(f).convert('RGB')).astype(np.float32)/255
def hsv(a):
    mx=a.max(-1);mn=a.min(-1);d=mx-mn;s=np.where(mx>0,d/np.maximum(mx,1e-6),0)
    r,g,b=a[...,0],a[...,1],a[...,2];h=np.zeros_like(mx)
    m=d>1e-6
    rc=(mx==r)&m;gc=(mx==g)&m&~rc;bc=(mx==b)&m&~rc&~gc
    h[rc]=((g-b)[rc]/d[rc])%6;h[gc]=((b-r)[gc]/d[gc])+2;h[bc]=((r-g)[bc]/d[bc])+4
    return h*60,s,mx
def model_mask_render(a):
    bg=a[3,3];return np.abs(a-bg).sum(-1)>0.05
def model_mask_concept(a):
    bg=np.median(np.concatenate([a[:20,:20].reshape(-1,3),a[:20,-20:].reshape(-1,3)]),0)
    return np.abs(a-bg).sum(-1)>0.16
def stats(a,m):
    h,s,v=hsv(a);L=(0.2126*a[...,0]+0.7152*a[...,1]+0.0722*a[...,2])[m];hh=h[m];ss=s[m]
    out={'sat':float(ss.mean()),'p5':float(np.percentile(L,5)),'p50':float(np.percentile(L,50)),'p95':float(np.percentile(L,95)),'n':int(m.sum())}
    g={'orange-red':((hh<40)|(hh>340)),'yellow':((hh>=40)&(hh<75)),'green':((hh>=75)&(hh<150)),'teal':((hh>=150)&(hh<210)),'blue-violet':((hh>=210)&(hh<=340))}
    for k,v in g.items(): out[k]=float(100*v.mean())
    return out
def report(files):
    rows={}
    for name,f,kind in files:
        a=load(f);m=model_mask_concept(a) if kind=='c' else model_mask_render(a);rows[name]=stats(a,m)
    keys=['sat','p5','p50','p95','orange-red','yellow','green','teal','blue-violet','n']
    print('%-12s'%'metric'+''.join('%12s'%n for n in rows))
    for k in keys: print('%-12s'%k+''.join('%12.3f'%rows[n][k] if k!='n' else '%12d'%rows[n][k] for n in rows))
    return rows
if __name__=='__main__':
    report([('concept','/home/nghialt/Desktop/DataHDD1/Paseo/Coconut_Post/01_Concept/Coconut_Post_v01.png','c')]+[(f.split('/')[-1][:10],f,'r') for f in sys.argv[1:]])
