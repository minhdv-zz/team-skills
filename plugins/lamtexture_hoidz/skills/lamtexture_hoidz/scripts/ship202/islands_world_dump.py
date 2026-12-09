import bpy, sys, bmesh, json, colorsys
from mathutils import Vector
fbx,out=sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
res={}
for o in bpy.data.objects:
    if o.type!='MESH': continue
    me=o.data; bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    mw=o.matrix_world; mn3=mw.to_3x3()
    uv=bm.loops.layers.uv.active
    par={}
    def f(a):
        while par.setdefault(a,a)!=a:
            par[a]=par[par[a]]; a=par[a]
        return a
    for fc in bm.faces:
        ks=[(l.vert.index, round(l[uv].uv.x,5), round(l[uv].uv.y,5)) for l in fc.loops]
        for k in ks: f(k)
        for i in range(1,len(ks)): par[f(ks[i])]=f(ks[0])
    groups={}
    for fc in bm.faces:
        l=fc.loops[0]; k=f((l.vert.index, round(l[uv].uv.x,5), round(l[uv].uv.y,5)))
        groups.setdefault(k,[]).append(fc.index)
    L=[]
    for gi,(k,fs) in enumerate(groups.items()):
        pts=[mw@v.co for i in fs for v in bm.faces[i].verts]
        mn=[min(p[i] for p in pts) for i in range(3)]; mx=[max(p[i] for p in pts) for i in range(3)]
        n=sum(((mn3@bm.faces[i].normal)*bm.faces[i].calc_area() for i in fs),Vector())
        area=sum(bm.faces[i].calc_area() for i in fs)
        L.append(dict(id=gi,faces=fs,nf=len(fs),mn=mn,mx=mx,n=list(n.normalized()) if n.length>0 else [0,0,0],area=area))
    res[o.name]=L
json.dump(res,open(out,'w'))
