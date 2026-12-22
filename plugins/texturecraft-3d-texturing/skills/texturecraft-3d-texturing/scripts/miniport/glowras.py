import math
import json
from PIL import Image
N=2048
J=json.load(open('/tmp/mpw/glowdepth.json'))
im=Image.new('RGB',(N,N),(232,101,10)); px=im.load()
def ramp(t):
    t=max(0,min(1,t))
    stops=[(0,(214,78,4)),(0.45,(255,168,20)),(0.8,(255,222,90)),(1,(255,246,176))]
    for (a,ca),(b,cb) in zip(stops,stops[1:]):
        if t<=b:
            k=(t-a)/(b-a); return tuple(int(ca[i]+(cb[i]-ca[i])*k) for i in range(3))
    return stops[-1][1]
def tri(P,V):
    xs=[p[0] for p in P];ys=[p[1] for p in P]
    a,b,c=P; den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(den)<1e-9: return
    for y in range(max(0,int(min(ys))-1),min(N-1,int(max(ys))+1)+1):
        for x in range(max(0,int(min(xs))-1),min(N-1,int(max(xs))+1)+1):
            w0=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/den; w1=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/den; w2=1-w0-w1
            if min(w0,w1,w2)>=-0.08: px[x,y]=ramp(w0*V[0]+w1*V[1]+w2*V[2])
for f in J:
    P=[(u*N,(1-v)*N) for u,v in f['uv']]
    if f['mode']=='radial':
        cx=sum(p[0] for p in P)/4; cy=sum(p[1] for p in P)/4
        hw=(max(p[0] for p in P)-min(p[0] for p in P))/2; hh=(max(p[1] for p in P)-min(p[1] for p in P))/2
        for y in range(int(min(p[1] for p in P))-1,int(max(p[1] for p in P))+2):
            for x in range(int(min(p[0] for p in P))-1,int(max(p[0] for p in P))+2):
                d=math.hypot((x-cx)/hw,(y-cy+hh*0.25)/hh) if False else ((((x-cx)/hw)**2+((y-cy+hh*0.2)/hh)**2)**.5)
                px[x,y]=ramp(1-d**1.2*0.85)
    else:
        V=f['v']
        for i in range(1,len(P)-1): tri((P[0],P[i],P[i+1]),(V[0],V[i],V[i+1]))
im.save('/home/nghialt/Desktop/DataHDD1/PirateWars/Map/TextureCraft/emblems/miniport/glow_depth_v2.png'); print('ok')
