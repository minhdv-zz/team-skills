import numpy as np,json,sys
from PIL import Image
P='/home/nghialt/Desktop/DataHDD1/Paseo/Coconut_Post/05_Texture/'
part=np.load('/tmp/cp_work/atlas_v13/part.npy')[::-1][1::2,1::2].astype(int)
pos=np.load('/tmp/cp_work/atlas_v13/pos.npy')[::-1][1::2,1::2].astype(np.float32)
names=[str(n) for n in np.load('/tmp/cp_work/atlas_v13/names.npy',allow_pickle=True)]
M=json.load(open(P+'materials.json'))['by_material'];cls_of={p:k for k,v in M.items() for p in v}
cls=np.array([cls_of.get(n,'?') for n in names]+['?'])[part]       # part=-1 -> '?'
nm=np.array(names+['?'])[part]
def rgb2hsv(a):
    mx=a.max(-1);mn=a.min(-1);d=mx-mn;s=np.where(mx>1e-6,d/np.maximum(mx,1e-6),0);r,g,b=a[...,0],a[...,1],a[...,2];h=np.zeros_like(mx);m=d>1e-6
    rc=(mx==r)&m;gc=(mx==g)&m&~rc;bc=(mx==b)&m&~rc&~gc
    h[rc]=((g-b)[rc]/d[rc])%6;h[gc]=((b-r)[gc]/d[gc])+2;h[bc]=((r-g)[bc]/d[bc])+4
    return h*60,s,mx
def hsv2rgb(h,s,v):
    h=(h%360)/60;c=v*s;x=c*(1-np.abs(h%2-1));m=v-c;z=np.zeros_like(h)
    i=np.floor(h).astype(int)%6
    r=np.choose(i,[c,x,z,z,x,c]);g=np.choose(i,[x,c,c,x,z,z]);b=np.choose(i,[z,z,x,c,c,x])
    return np.stack([r+m,g+m,b+m],-1)
def sm(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def vnoise(p,freq,seed):
    rng=np.random.default_rng(seed);G=24;lat=rng.random((G,G,G)).astype(np.float32)
    q=p*freq;i=np.floor(q).astype(int);f=q-i;f=f*f*(3-2*f);i0=i%G;i1=(i+1)%G
    def L(ix,iy,iz): return lat[ix%G,iy%G,iz%G]
    c=0
    for dx in(0,1):
        for dy in(0,1):
            for dz in(0,1):
                w=(f[...,0] if dx else 1-f[...,0])*(f[...,1] if dy else 1-f[...,1])*(f[...,2] if dz else 1-f[...,2])
                c=c+w*L(i[...,0]+dx,i[...,1]+dy,i[...,2]+dz)
    return c*2-1
PROT_NAMES=('Brass rim','Port rivet','Handle','Knob base','Glass','Nail','Door board','Door leaf','Door reveal','Opening','Slot','Foam edge','Pier wash','Letter','Label','Seal')
prot=np.zeros(part.shape,bool)
for i,n in enumerate(names):
    if n.startswith(PROT_NAMES): prot|=part==i
def tonecurve(Y,pts):
    xs,ys=zip(*pts);return np.interp(Y,xs,ys)
def grade(src,prm):
    a=src.astype(np.float32)/255;valid=part>=0
    h,s,v=rgb2hsv(a)
    free=valid&~prot
    # 1) hue: yellow -> orange (sand, wood, warm), lime -> green
    w=sm(66,52,h)*sm(30,40,h)          # weight 1 for hue 40..52, fades to 0 at 66
    ysh=np.full(h.shape,prm['yel_shift'],np.float32)
    for c_,v_ in prm['cls_yel'].items(): ysh=np.where(cls==c_,v_,ysh)
    h=np.where(free,h-ysh*w,h)
    wl=sm(66,72,h)*sm(90,80,h)         # lime 72..80
    h=np.where(free&np.isin(cls,['lime','leaf']),h+prm['lime_shift']*wl,h)
    # 2) saturation gain (stronger for mid sat; whites stay white)
    cg=np.ones(h.shape,np.float32)
    for c_,v_ in prm['cls_sat'].items(): cg=np.where(cls==c_,v_,cg)
    de_=np.clip(4.24-np.hypot(pos[...,0],pos[...,2]),0,None)
    cg=np.where(cls=='sea',prm.get('sea_sat',0.0)*sm(0.12,0.4,de_),cg)
    gain=1+prm['sat']*cg*(1-0.5*sm(0.5,1.0,s))*sm(0.05,0.30,s)
    s=np.where(free,np.clip(s*gain,0,1),s)
    # shingle first row a bit deeper
    deep=free&(cls=='deep');s=np.where(deep,np.clip(s+prm['deep_sat'],0,1),s);v=np.where(deep,v*prm['deep_v'],v)
    rgb=hsv2rgb(h,s,v)
    # keep the luminance of the source through hue/saturation changes (a saturated colour of equal V is darker)
    Y0=0.2126*a[...,0]+0.7152*a[...,1]+0.0722*a[...,2];Y1=0.2126*rgb[...,0]+0.7152*rgb[...,1]+0.0722*rgb[...,2]
    rgb=np.where(free[...,None],np.clip(rgb*(Y0/np.maximum(Y1,1e-4))[...,None],0,1),rgb)
    cv=np.ones(h.shape,np.float32)
    for c_,v_ in prm['cls_v'].items(): cv=np.where(cls==c_,v_,cv)
    cv=np.where(cls=='sea',1-(1-prm.get('sea_v',1.0))*sm(0.12,0.4,de_),cv)
    rgb=np.where(free[...,None],np.clip(rgb*cv[...,None],0,1),rgb)
    # 3) tone curve on luma, preserve chroma ratios
    Y=0.2126*rgb[...,0]+0.7152*rgb[...,1]+0.0722*rgb[...,2];Y2=tonecurve(Y,prm['curve']);k=Y2/np.maximum(Y,1e-4)
    rgb=np.where(free[...,None],rgb*k[...,None],rgb)
    rgb=np.clip(rgb,0,1)
    # 4) stone to purple-grey, violet in shadows
    st=free&(cls=='stone');rgb[...,2]=np.where(st,np.clip(rgb[...,2]+prm['stone_b'],0,1),rgb[...,2]);rgb[...,1]=np.where(st,rgb[...,1]+prm['stone_g'],rgb[...,1])
    Y=0.2126*rgb[...,0]+0.7152*rgb[...,1]+0.0722*rgb[...,2]
    wv=sm(prm['viol_lo'],prm['viol_hi'],Y)*prm['viol']*free
    tint=np.array(prm['viol_col'],np.float32)/255
    rgb=rgb*(1-wv[...,None])+(tint*Y[...,None]/max(0.2126*tint[0]+0.7152*tint[1]+0.0722*tint[2],1e-3))*wv[...,None]
    # 5) smooth hand-painted variation by world position (large patches only, no grain)
    n1=vnoise(pos,1.1,11);n2=vnoise(pos,2.3,12)
    var=(0.65*n1+0.35*n2)
    big=np.isin(cls,['wall','sand','sea','deep','tile','mint','plank','oak'])&free
    vh=np.full(h.shape,prm['var_h'],np.float32)
    for c_,v_ in prm['cls_varh'].items(): vh=np.where(cls==c_,v_,vh)
    k=1+prm['var_l']*var*big;rgb=rgb*k[...,None]
    hh,ss,vv=rgb2hsv(np.clip(rgb,0,1));hh=hh+vh*vnoise(pos,1.6,13)*big;rgb=hsv2rgb(hh,ss,vv)
    return np.clip(rgb*255+0.5,0,255).astype(np.uint8)
DEF=dict(yel_shift=7,lime_shift=3,sat=0.15,deep_sat=0.03,deep_v=0.96,
 curve=[(0,0.0),(0.15,0.17),(0.418,0.46),(0.685,0.665),(0.897,0.85),(1.0,0.95)],
 cls_yel={},cls_sat={},cls_varh={},cls_v={},
 stone_b=0.04,stone_g=0.01,viol=0.35,viol_hi=0.20,viol_lo=0.50,viol_col=[110,90,200],var_l=0.025,var_h=1.5)
if __name__=='__main__':
    prm=dict(DEF)
    if len(sys.argv)>2: prm.update(json.loads(sys.argv[2]))
    src=np.array(Image.open(P+'Textures_v13_nolight/mesh_M_Coconut_baseColor.png').convert('RGB'))
    out=grade(src,prm);Image.fromarray(out).save(sys.argv[1]);json.dump(prm,open(sys.argv[1]+'.json','w'))
    d=np.abs(out.astype(int)-src.astype(int)).sum(-1);print('saved',sys.argv[1],'changed',(d>3).mean())
