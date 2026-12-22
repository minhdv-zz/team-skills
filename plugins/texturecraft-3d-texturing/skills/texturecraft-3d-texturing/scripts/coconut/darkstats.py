import numpy as np,sys
from noise import *
def stats(f,top=12,thr=(20,40)):
    l,a=lum(f);m=part>=0;out={}
    for t in thr: out[t]=int(((l<t)&m).sum())
    rows=[]
    for i,n in enumerate(names):
        k=part==i
        if k.sum()>=30: rows.append((float(np.median(l[k])),n,int(k.sum()),int((l[k]<40).sum()),float(l[k].min())))
    rows.sort();return out,int(m.sum()),rows[:top]
if __name__=='__main__':
    for f in sys.argv[1:]:
        o,n,r=stats(f);print(f.split('/')[-2],'texels<20:',o[20],' <40:',o[40],' of',n)
        for x in r: print('   median %5.1f  %-16s n=%5d  n<40=%5d  min %.0f'%x)
