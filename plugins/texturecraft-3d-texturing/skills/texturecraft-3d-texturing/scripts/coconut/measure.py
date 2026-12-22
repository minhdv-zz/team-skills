import json,sys
from PIL import Image
import numpy as np
C=Image.open('/home/nghialt/Desktop/DataHDD1/Paseo/Coconut_Post/01_Concept/Coconut_Post_v01.png').convert('RGB')
S=Image.open(sys.argv[1] if len(sys.argv)>1 else '/tmp/cp_work/shot.png').convert('RGB')
R=json.load(open('/tmp/cp_work/regions.json'))
def med(im,b,f=None):
    a=np.array(im.crop(tuple(b))).reshape(-1,3).astype(int)
    if f=='green': a=a[(a[:,1]>a[:,0]+10)&(a[:,1]>a[:,2]+30)]
    return np.median(a,0).astype(int)
res={}
for k,v in R.items():
    f=v.get('filter');c=med(C,v['c'],f);s=med(S,v['s'],f);res[k]=(c.tolist(),s.tolist())
    print('%-13s concept %-15s ours %-15s delta %s'%(k,tuple(int(x) for x in c),tuple(int(x) for x in s),tuple(int(x) for x in c-s)))
json.dump(res,open('/tmp/cp_work/meas.json','w'))
