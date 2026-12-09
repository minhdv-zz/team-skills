import bpy, bmesh, sys, json
fbx,out=sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx)
N=2048
faces=[]   # (cls, area_uv_px, key_edges, bbox)
for o in bpy.data.objects:
    if o.type!='MESH': continue
    bm=bmesh.new(); bm.from_mesh(o.data); uvl=bm.loops.layers.uv.active
    for f in bm.faces:
        pts=[(round(l[uvl].uv.x*N,1),round(l[uvl].uv.y*N,1)) for l in f.loops]
        area=0.5*abs(sum(pts[i][0]*pts[(i+1)%len(pts)][1]-pts[(i+1)%len(pts)][0]*pts[i][1] for i in range(len(pts))))
        edges=[frozenset((pts[i],pts[(i+1)%len(pts)])) for i in range(len(pts))]
        faces.append((o.name,area,edges,pts))
parent=list(range(len(faces)))
def find(x):
    while parent[x]!=x: parent[x]=parent[parent[x]]; x=parent[x]
    return x
emap={}
for i,(c,a,es,p) in enumerate(faces):
    for e in es:
        if e in emap: parent[find(i)]=find(emap[e])
        else: emap[e]=i
isl={}
for i,f in enumerate(faces): isl.setdefault(find(i),[]).append(i)
res=[]
for k,ids in isl.items():
    ca={}
    xs=[];ys=[]
    for i in ids:
        ca[faces[i][0]]=ca.get(faces[i][0],0)+faces[i][1]
        for p in faces[i][3]: xs.append(p[0]); ys.append(p[1])
    if len(ca)>1:
        res.append({'classes':{c.replace('ship_',''):round(a) for c,a in ca.items()},'bbox':[min(xs),min(ys),max(xs),max(ys)]})
json.dump(res,open(out,'w'),indent=1); print('MIXED',len(res),'of',len(isl),'islands')
for r in res: print('MIXED',r['classes'],[round(v) for v in r['bbox']])
