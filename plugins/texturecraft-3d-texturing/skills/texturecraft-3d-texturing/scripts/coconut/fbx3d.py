"""Parse binary FBX -> per part: 3D vertices, polygons (indices), UV per corner (pure python/numpy, no Blender)."""
import struct,zlib,numpy as np
def parse(path):
    b=open(path,'rb').read();ver=struct.unpack('<I',b[23:27])[0];big=ver>=7500
    def rec(o):
        if big: end,np_,pl,nl=struct.unpack('<QQQB',b[o:o+25]);o+=25
        else: end,np_,pl,nl=struct.unpack('<IIIB',b[o:o+13]);o+=13
        if end==0: return None,o
        name=b[o:o+nl].decode();o+=nl;props=[];p=o
        for _ in range(np_):
            t=chr(b[p]);p+=1
            if t in 'YCIFDL':
                fmt={'Y':'<h','C':'<B','I':'<i','F':'<f','D':'<d','L':'<q'}[t];props.append(struct.unpack_from(fmt,b,p)[0]);p+=struct.calcsize(fmt)
            elif t in 'fdlib':
                n,enc,cl=struct.unpack_from('<III',b,p);p+=12;raw=b[p:p+cl];p+=cl
                if enc==1: raw=zlib.decompress(raw)
                props.append(np.frombuffer(raw,dtype={'f':'<f4','d':'<f8','l':'<i8','i':'<i4','b':'u1'}[t]))
            elif t in 'SR':
                n=struct.unpack_from('<I',b,p)[0];p+=4;props.append(b[p:p+n]);p+=n
        o2=o+pl;kids=[]
        while o2<end:
            k,o2=rec(o2)
            if k is None: break
            kids.append(k)
        return (name,props,kids),end
    o=27;top=[]
    while o<len(b):
        n,o=rec(o)
        if n is None: break
        top.append(n)
    return top
def load(path):
    top=parse(path);f=lambda k,n:[c for c in k if c[0]==n]
    obj=f(top,'Objects')[0][2];conn=f(top,'Connections')[0][2]
    models={p[0]:p[1].split(b'\x00')[0].decode() for n,p,k in obj if n=='Model'}
    geoms={p[0]:k for n,p,k in obj if n=='Geometry'}
    # model transforms are identity (world-space export) -> vertices are world coords
    g2m={p[1]:models[p[2]] for n,p,k in conn if p[0]==b'OO' and p[1] in geoms and p[2] in models}
    parts={}
    for gid,k in geoms.items():
        V=f(k,'Vertices')[0][1][0].reshape(-1,3);pvi=f(k,'PolygonVertexIndex')[0][1][0]
        lay=f(k,'LayerElementUV')[0][2];lc={c[0]:c[1][0] for c in lay}
        uv=lc['UV'].reshape(-1,2);ui=lc['UVIndex']
        polys=[];cur=[];corner=0;cuv=[]
        for idx in pvi:
            cur.append(idx if idx>=0 else ~idx);cuv.append(corner);corner+=1
            if idx<0: polys.append((np.array(cur),uv[ui[cuv]]));cur=[];cuv=[]
        parts[g2m[gid]]=(V,polys)
    return parts

def _rot(deg,order='XYZ'):
    r=np.radians(deg);cx,cy,cz=np.cos(r);sx,sy,sz=np.sin(r)
    Rx=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]);Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]);Rz=np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
    return Rz@Ry@Rx   # eEulerXYZ
def load_world(path):
    top=parse(path);f=lambda k,n:[c for c in k if c[0]==n]
    obj=f(top,'Objects')[0][2];conn=f(top,'Connections')[0][2]
    models={};tr={}
    for n,p,k in obj:
        if n!='Model':continue
        models[p[0]]=p[1].split(b'\x00')[0].decode();d={}
        for pk in f(k,'Properties70')[0][2]:
            name=pk[1][0].decode()
            if name in('Lcl Translation','Lcl Rotation','Lcl Scaling','PreRotation','PostRotation'): d[name]=np.array(pk[1][4:7],float)
        tr[p[0]]=d
    parent={p[1]:p[2] for n,p,k in conn if p[0]==b'OO' and p[1] in models and p[2] in models}
    par=load(path)
    out={}
    gid_by_model={}
    geoms={p[0]:k for n,p,k in obj if n=='Geometry'}
    for n,p,k in conn:
        if p[0]==b'OO' and p[1] in geoms and p[2] in models: gid_by_model[p[2]]=p[1]
    def M(mid):
        d=tr[mid];T=d.get('Lcl Translation',np.zeros(3));S=d.get('Lcl Scaling',np.ones(3))
        R=_rot(d.get('Lcl Rotation',np.zeros(3)));Rp=_rot(d.get('PreRotation',np.zeros(3)));Rq=_rot(d.get('PostRotation',np.zeros(3)))
        A=Rp@R@np.linalg.inv(Rq)@np.diag(S)
        W=np.eye(4);W[:3,:3]=A;W[:3,3]=T
        return (M(parent[mid])@W) if mid in parent else W
    for mid,name in models.items():
        if mid not in gid_by_model: continue
        V,polys=par[name];W=M(mid)
        Vw=(V@W[:3,:3].T)+W[:3,3]
        out[name]=(Vw,polys)
    return out
