import math
import json,random
from PIL import Image,ImageDraw,ImageFilter
random.seed(11)
N=4096; SS=N
d=json.load(open('/tmp/mp/uvs_new.json'))
def px(u,v): return (u*N,(1-v)*N)
def hexc(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
def jit(c,a):
    k=1+random.uniform(-a,a); return tuple(max(0,min(255,int(x*k))) for x in c)
im=Image.new('RGB',(N,N),(0,0,0)); dr=ImageDraw.Draw(im)
def poly(polys,fill):
    for p in polys: dr.polygon([px(u,v) for u,v in p['uv']],fill=fill)
# ---------- roof
R=d['480']
us=[u for p in R for u,v in p['uv']]; vs=[v for p in R for u,v in p['uv']]
ru0,ru1,rv0,rv1=min(us),max(us),min(vs),max(vs)
BASE=hexc('#4f4a60')
# fill all roof polys with base (expanded by drawing rect to cover padding)
dr.rectangle((px(ru0,rv1)[0]-6,px(ru0,rv1)[1]-6,px(ru1,rv0)[0]+6,px(ru1,rv0)[1]+6),fill=hexc('#26232f'))
def slope_range(ids):
    vv=[v for i in ids for u,v in R[i]['uv']]; return min(vv),max(vv)
front=slope_range([26,54,55,17]); back=slope_range([1,38,39,9])
print('front v',front,'back v',back)
def tone(c,a,hs=0.0):
    k=1+random.uniform(-a,a); r,g,b=c
    return (max(0,min(255,int(r*k*(1+hs)))),max(0,min(255,int(g*k))),max(0,min(255,int(b*k*(1-hs*0.6)))))
TINT=[]
def merge(vals,gap):
    vals=sorted(vals); out=[vals[0]]
    for v in vals[1:]:
        if v-out[-1]>=gap: out.append(v)
    return out
EV=merge([round(v,4) for p in R for u,v in p['uv']]+[rv0,rv1],0.0035)
EU=merge([round(u,4) for p in R for u,v in p['uv']]+[ru0,ru1],0.0035)
def split(lo,hi,target,jit):
    n=max(1,round((hi-lo)/target)); w=[random.uniform(1-jit,1+jit) for _ in range(n)]; t=sum(w)
    out=[]; x=lo
    for k in range(n):
        out.append((x,x+(hi-lo)*w[k]/t)); x+=(hi-lo)*w[k]/t
    return out
def wavefn(amp):
    p1,p2=random.uniform(0,6.28),random.uniform(0,6.28)
    l1,l2=random.uniform(0.07,0.14),random.uniform(0.03,0.05)
    a2=amp*random.uniform(0.15,0.3)
    return lambda u: amp*math.sin(6.283*(u-ru0)/l1+p1)+a2*math.sin(6.283*(u-ru0)/l2+p2)
def shingles(vr,rows,cols):
    RH=(rv1-rv0)/rows; CW=(ru1-ru0)/cols; PX=1.0/N
    for vi in range(len(EV)-1):
        rws=split(EV[vi],EV[vi+1],RH,0.18)
        for ri,(va,vb) in enumerate(rws):
            first,last=(ri==0),(ri==len(rws)-1)
            for ui in range(len(EU)-1):
                for (ua2,ub2) in split(EU[ui],EU[ui+1],CW,0.35):
                    col=tone(BASE,0.13,random.uniform(-0.05,0.05))
                    for (tu,tv) in TINT:
                        if ua2<=tu<=ub2 and va<=tv<=vb: col=tone(hexc('#696e93'),0.06,0.0)
                    if random.random()<0.10: col=tuple(int(x*1.10) for x in tone(BASE,0.05,0.0))
                    rh=vb-va
                    ob=0.0 if first else random.uniform(-0.16,0.16)*rh
                    ot=0.0 if last else random.uniform(-0.16,0.16)*rh
                    lb,lt=va+ob,vb+ot
                    x0,y1=px(ua2,lb); x1,y0=px(ub2,lt)
                    dr.rounded_rectangle((x0+1,y0+1,x1-1,y1-1),radius=6,fill=col)
                    hi=tuple(min(255,int(x*1.30)) for x in col); lo=tuple(int(x*0.62) for x in col)
                    dr.line((x0+4,y1-4,x1-4,y1-4),fill=hi,width=4)
                    dr.line((x0+4,y0+3,x1-4,y0+3),fill=lo,width=3)
                    dr.line((x0+3,y0+3,x0+3,y1-4),fill=tuple(min(255,int(x*1.12)) for x in col),width=2)
                    dr.line((x1-1,y0,x1-1,y1),fill=hexc('#2c2833'),width=3)
                    if random.random()<0.18:
                        cx=random.uniform(x0+8,x1-8); dr.line((cx,y0+6,cx+random.uniform(-6,6),y0+(y1-y0)*0.5),fill=lo,width=2)
    print('roof v-edges',len(EV),'u-edges',len(EU))
bv0,bv1=back
for (uf,vf) in [(0.14,0.45),(0.20,0.30),(0.26,0.55),(0.60,0.55),(0.66,0.35),(0.72,0.60),(0.30,0.40),(0.55,0.35)]:
    TINT.append((ru0+uf*(ru1-ru0), bv0+vf*(bv1-bv0)))
shingles((rv0,rv1),18,12)
# bonus: darker ridge/eave bands unchanged
def patch(vr,uf,vf,w,h,col,edge):
    v0,v1=vr; u=ru0+uf*(ru1-ru0); v=v0+vf*(v1-v0)
    x0,y1=px(u,v); x1,y0=px(u+w*(ru1-ru0),v+h*(v1-v0))
    dr.rectangle((x0,y0,x1,y1),fill=edge)
    dr.rectangle((x0+4,y0+4,x1-4,y1-4),fill=col)
    dr.line((x0+5,y0+5,x1-5,y0+5),fill=tuple(min(255,int(c*1.18)) for c in col),width=4)
    dr.line((x0+5,y0+5,x0+5,y1-5),fill=tuple(min(255,int(c*1.12)) for c in col),width=3)
    dr.line((x0+4,y1-4,x1-4,y1-4),fill=tuple(int(c*0.75) for c in col),width=4)
BLUE=hexc('#8a90b8'); BEDGE=hexc('#4e5078')
# clusters of overlapping flat tiles, like the front roof patches

# ---------- walls
W=[p for p in d['504']]
wuu=[u for p in W for u,v in p['uv']]; wu0,wu1=min(wuu),max(wuu)
vv=[v for p in W for u,v in p['uv']]; wv0,wv1=min(vv),max(vv)
WB=hexc('#464459'); MORT=hexc('#2a2836')
dr.rectangle((px(wu0,wv1)[0]-4,px(wu0,wv1)[1]-4,px(wu1,wv0)[0]+4,px(wu1,wv0)[1]+4),fill=MORT)
courses=8; WBc=hexc('#524f68'); MORT=hexc('#23212e')
hh=[random.uniform(0.85,1.2) for _ in range(courses)]; th=sum(hh); uc=wu0
for c in range(courses):
    ch=(wu1-wu0)*hh[c]/th; ua=uc; ub=uc+ch; uc=ub
    v=wv0-random.uniform(0,0.02)
    while v<wv1:
        bl=random.uniform(0.011,0.024)
        va=max(v,wv0); vb=min(v+bl,wv1); v+=bl
        if vb-va>0.002:
            col=tone(WBc,0.20,random.uniform(-0.08,0.08))
            if random.random()<0.12: col=tuple(int(x*0.74) for x in col)
            xa,xb=sorted((px(ua,0)[0],px(ub,0)[0])); ya,yb=sorted((px(0,va)[1],px(0,vb)[1]))
            if yb-ya<24 or xb-xa<24: continue
            dr.rounded_rectangle((xa+2,ya+2,xb-2,yb-2),radius=9,fill=col)
            hi=tuple(min(255,int(x*1.32)) for x in col); lo=tuple(int(x*0.66) for x in col)
            dr.line((xa+5,ya+5,xb-5,ya+5),fill=hi,width=4)
            dr.line((xa+5,ya+5,xa+5,yb-5),fill=hi,width=3)
            dr.line((xa+5,yb-4,xb-5,yb-4),fill=lo,width=4)
            pass
# ---------- awning stripes
A=d['368']
au=[u for p in A for u,v in p['uv']]; av=[v for p in A for u,v in p['uv']]
a0,a1,b0,b1=min(au),max(au),min(av),max(av)
cols=[hexc('#f0edd9') if i%2==0 else hexc('#2a2528') for i in range(5)]
sw=(a1-a0)/5
tc_=[(sum(u for u,v in p['uv'])/len(p['uv']),sum(v for u,v in p['uv'])/len(p['uv'])) for p in A[:5]]
along_v=(max(c[1] for c in tc_)-min(c[1] for c in tc_))>(max(c[0] for c in tc_)-min(c[0] for c in tc_))
print('awning stripes along', 'v' if along_v else 'u')
if not along_v:
    for i,c in enumerate(cols):
        xa,yb=px(a0+i*sw,b0-0.002); xb,ya=px(a0+(i+1)*sw,b1+0.002)
        dr.rectangle((xa,ya,xb,yb),fill=c)
else:
    sh=(b1-b0)/5
    for i,c in enumerate(cols):
        xa,yb=px(a0-0.002,b0+i*sh); xb,ya=px(a1+0.002,b0+(i+1)*sh)
        dr.rectangle((xa,ya,xb,yb),fill=c)
F=d['289']
fu=[u for p in F for u,v in p['uv']]; fv=[v for p in F for u,v in p['uv']]
B=json.load(open('/tmp/mp/uvs_banner.json'))
def centroid(polys):
    sa=sx=sy=0
    for p in polys:
        q=p['uv']; n=len(q)
        for i in range(1,n-1):
            (x0,y0),(x1,y1),(x2,y2)=q[0],q[i],q[i+1]
            ar=abs((x1-x0)*(y2-y0)-(x2-x0)*(y1-y0))/2
            sa+=ar; sx+=ar*(x0+x1+x2)/3; sy+=ar*(y0+y1+y2)/3
    return sx/sa,sy/sa
fdu=max(fu)-min(fu); cu,cv=centroid(B['289']); cu+=0.03*fdu; print('flag centroid',cu,cv,'bbox centre',(max(fu)+min(fu))/2,(max(fv)+min(fv))/2)
sk=Image.open('/home/nghialt/Desktop/DataHDD1/PirateWars/Map/TextureCraft/emblems/miniport/miniport_skull_v1.png').convert('RGB')
eu,ev=0.155*fdu/0.248,0.135*fdu/0.248
w=int(eu*N); h=int(ev*N)
sk=sk.resize((w,h),Image.LANCZOS)
FC=(56,56,70)
dr.rectangle((min(fu)*N-4,(1-max(fv))*N-4,max(fu)*N+4,(1-min(fv))*N+4),fill=FC)
mk=sk.convert('L').point(lambda p:0 if p<30 else min(255,(p-30)*4))
im.paste(sk,(int(cu*N-w/2),int((1-cv)*N-h/2)),mk)
bu=[u for p in B['280'] for u,v in p['uv']]; bv=[v for p in B['280'] for u,v in p['uv']]
bcu=(min(bu)+max(bu))/2; bcv=min(bv)+0.60*(max(bv)-min(bv))
bw=int(0.200*N); bh=int(0.200*N*1.0)
sk2=Image.open('/home/nghialt/Desktop/DataHDD1/PirateWars/Map/TextureCraft/emblems/miniport/miniport_skull_v1.png').convert('RGB').resize((bw,bh),Image.LANCZOS)
dr.rectangle((min(bu)*N-4,(1-max(bv))*N-4,max(bu)*N+4,(1-min(bv))*N+4),fill=FC)
im.paste(sk2,(int(bcu*N-bw/2),int((1-bcv)*N-bh/2)),sk2.convert('L').point(lambda p:0 if p<30 else min(255,(p-30)*4)))
im=im.resize((2048,2048),Image.LANCZOS)
im.save('/home/nghialt/Desktop/DataHDD1/PirateWars/Map/TextureCraft/emblems/miniport/miniport_detail_v30.png')
print('saved')
