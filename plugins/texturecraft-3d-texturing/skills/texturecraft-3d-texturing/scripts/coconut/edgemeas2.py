import numpy as np,sys
from PIL import Image
ca=np.load('/tmp/cp_work/atlas/m_ca.npy')[::2,::2];d=np.load('/tmp/cp_work/atlas/m_d.npy')[::2,::2];tv=np.load('/tmp/cp_work/atlas/m_tv.npy')[::2,::2]
ol=np.array(Image.open('/tmp/cp_work/atlas/outline.png').convert('RGB'))[::-1].astype(int).sum(2)
img=np.array(Image.open(sys.argv[1]).convert('RGB'))[::-1].astype(int)
for k,n in {1:'row1 deep',2:'row2 tile',3:'row3 mint'}.items():
    r=ca==k
    rim=r&(ol>np.percentile(ol[r],93))             # strongest 7% of rim-light texels = the lit lower rim
    face=r&(d>=14)&(tv>0.45)&(tv<0.9)
    f=lambda m:(tuple(int(x) for x in np.median(img[m],0)),int(m.sum()))
    print('%-10s lower rim %s | face %s'%(n,f(rim),f(face)))
