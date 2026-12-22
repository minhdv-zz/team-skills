import numpy as np,sys,json
from PIL import Image
part=np.load('/tmp/cp_work/atlas/part.npy');names=list(np.load('/tmp/cp_work/atlas/names.npy'))
img=np.array(Image.open(sys.argv[1]).convert('RGB'))[::-1].astype(float)   # v-up, 1024
L=img@np.array([0.299,0.587,0.114])
p1=part[::2,::2]
fr=[n for n in sorted([n for n in names if n.startswith('Frond')],key=lambda n:(len(n),n)) if n=='Frond' or int(n.split('.')[1])<=32]
res={}
for n in fr:
    m=(p1==names.index(n));ys,xs=np.nonzero(m)
    if len(xs)<60: continue
    P=np.stack([xs,ys],1).astype(float);mu=P.mean(0);u,s,vt=np.linalg.svd(P-mu,full_matrices=False);u1,u2=vt[0],vt[1]
    a=(P-mu)@u1;c=(P-mu)@u2;lum=L[ys,xs]
    edges=np.linspace(a.min(),a.max(),10);cs=[];ms=[];ws=[];ss=[]
    for k in range(9):
        sel=(a>=edges[k])&(a<=edges[k+1]);
        if sel.sum()<8: continue
        ck=c[sel];lk=lum[sel];cb=np.round(ck).astype(int);lo=cb.min();hi=cb.max()
        prof=np.zeros(hi-lo+1);cnt=np.zeros(hi-lo+1)
        np.add.at(prof,cb-lo,lk);np.add.at(cnt,cb-lo,1);prof=prof/np.maximum(cnt,1)
        prof=np.convolve(prof,np.ones(3)/3,'same');prof[cnt==0]=-1
        cs.append(lo+prof.argmax());ms.append(0.5*(ck.min()+ck.max()));ws.append(ck.max()-ck.min());ss.append(0.5*(edges[k]+edges[k+1]))
    cs,ms,ws,ss=map(np.array,(cs,ms,ws,ss));W=ws.mean()/2   # normalise by mean half-width
    off=np.mean(np.abs(cs-ms))/W
    fit=np.polyfit(ss,cs,1);resid=cs-np.polyval(fit,ss);curve=np.sqrt(np.mean(resid**2))/W
    tilt=np.degrees(np.arctan(fit[0]))
    res[n]=(off,curve,tilt)
bad_off=[n for n,v in res.items() if v[0]>0.25];bad_cur=[n for n,v in res.items() if v[1]>0.12]
print('leaves measured',len(res),'| off-centre >25%:',len(bad_off),'| curved >12%:',len(bad_cur),'| mean |tilt| %.1f deg'%np.mean([abs(v[2]) for v in res.values()]))
for n in ['Frond.002','Frond.014','Frond.024','Frond.008','Frond.016']: 
    if n in res: print(' ',n,'off %.2f curve %.2f tilt %.1f'%res[n])
json.dump({k:list(v) for k,v in res.items()},open(sys.argv[2] if len(sys.argv)>2 else '/tmp/cp_work/leafres.json','w'))
if len(sys.argv)>3: print('off-centre list:',sorted(bad_off));print('curved list:',sorted(bad_cur))
