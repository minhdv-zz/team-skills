import bpy, bmesh, sys, json
SRC=sys.argv[sys.argv.index('--')+1]; DST=sys.argv[sys.argv.index('--')+2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=SRC)
meshes=[o for o in bpy.data.objects if o.type=='MESH']

ROPE={283,284,285,286,290,324,377,388,399,542,543,544,301,383,321,371,300,345,447,489,315,346,458,437,362,497,502}
STEEL={507,508,509,510,512,335,339,338,319,415,448,433,457,358,470,492,488,365,407,453,380,472}
GLOW={313,378,436,511}
CREAM={484,416}
GREY={323,375,390}
BLUE={281,298,353,372,495}
TAN={303,304,307,322,391,499,351,401}
STONE_EXPL={504,487,396}
PLANK={568,569,570,571,572,573,574,575,580,581,582,451,455,564,449,471,409,295,381,463,348,435,443,477,481,482}
CRATE_THIN={293,299,326,332,334,341,342,350,352,363,382,385,394,402,406,410,411,414,424,425,428,431,432,438,440,450,459,462,469,483,493,496,501}
POST={348,435,443,477,481,482,540,471,409}
CRATE_ALL={295,381,463}|CRATE_THIN
def classify(n,comp,part):
    n0=int(n)
    if n0 in (541,327): return 'rope'
    if n0 in (354,490): return 'beam'
    if n0 in (407,453,472): return 'beam'
    if n0 in (380,290): return 'steel'
    if n0==434: return 'beam'
    if n0 in POST: return 'post'
    if n0 in CRATE_ALL: return 'crate'
    if n0 in (566,554) and comp[0]==25: return 'post'
    f,c,d=comp
    n=int(n)
    if n==480: return 'roof'
    if n==368: return 'awning'
    if n==289: return 'flag'
    if n==280: return 'banner'
    if n in GLOW: return 'glow'
    if n in GREY: return 'roof_grey'
    if n in BLUE: return 'roof_blue'
    if n in TAN: return 'stone_tan'
    if n==504: return 'wall'
    if n in STONE_EXPL: return 'stone'
    if n in CREAM: return 'cream'
    if n==566 or n==554:
        return 'rope' if f==82 else 'plank'
    if n==539: return 'rope'
    if n==540: return 'plank'
    if n==567:
        if f==12: return 'glow'
        if f==8 and abs(d[2]-2.5)<0.3: return 'beam'
        return 'steel'
    if n==360: return 'rope' if f in (35,38,10) else 'steel'
    if n==379 or n==503: return 'rope' if f in (28,23) else 'steel'
    if n in ROPE: return 'rope'
    if n in STEEL: return 'steel'
    if n in PLANK or n in CRATE_THIN: return 'plank'
    # corner quoins of the house
    if (abs(c[0]+20.4)<0.8 or abs(c[0]-4.3)<0.8) and 14.4<c[1]<25.2 and c[2]<17 and f<=26 and max(d)<3.2:
        return 'stone'
    return 'beam'
bm_cls={}
objs_by_cls={}
for o in meshes:
    n=o.name.replace('polySurface','')
    bm=bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
    bm.faces.ensure_lookup_table()
    seen=set(); groups=[]
    for f in bm.faces:
        if f.index in seen: continue
        st=[f]; seen.add(f.index); fs=[]
        while st:
            c=st.pop(); fs.append(c.index)
            for e in c.edges:
                for nf in e.link_faces:
                    if nf.index not in seen: seen.add(nf.index); st.append(nf)
        vs=[v.co for fi in fs for v in bm.faces[fi].verts]
        mn=[min(v[i] for v in vs) for i in range(3)]; mx=[max(v[i] for v in vs) for i in range(3)]
        groups.append((fs,(len(fs),[(a+b)/2 for a,b in zip(mn,mx)],[b-a for a,b in zip(mn,mx)])))
    byc={}
    for fs,comp in groups: byc.setdefault(classify(n,comp,o),[]).extend(fs)
    bm.free()
    for cl,fidx in byc.items():
        b2=bmesh.new(); b2.from_mesh(o.data); b2.transform(o.matrix_world); b2.faces.ensure_lookup_table()
        keep=set(fidx)
        bmesh.ops.delete(b2,geom=[f for f in b2.faces if f.index not in keep],context='FACES')
        b2.verts.ensure_lookup_table()
        bmesh.ops.delete(b2,geom=[v for v in b2.verts if not v.link_faces],context='VERTS')
        me=bpy.data.meshes.new('t'); b2.to_mesh(me); b2.free()
        for m in o.data.materials: me.materials.append(m)
        ob=bpy.data.objects.new('t_'+cl,me); bpy.context.scene.collection.objects.link(ob)
        objs_by_cls.setdefault(cl,[]).append(ob)
total=0; final=[]
for cl,obs in objs_by_cls.items():
    with bpy.context.temp_override(active_object=obs[0],selected_editable_objects=obs,selected_objects=obs):
        bpy.ops.object.join()
    ob=obs[0]; ob.name='Miniport_'+cl; ob.data.name='Miniport_'+cl
    total+=len(ob.data.polygons); final.append((cl,len(ob.data.polygons)))
src_faces=sum(len(o.data.polygons) for o in meshes)
for o in meshes: bpy.data.objects.remove(o)
for o in list(bpy.data.objects):
    if o.type!='MESH': bpy.data.objects.remove(o)
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.fbx(filepath=DST,use_selection=True,object_types={'MESH'},axis_forward='-Z',axis_up='Y',global_scale=1.0,apply_unit_scale=True,add_leaf_bones=False)
print('RESULT',json.dumps({'src_faces':src_faces,'out_faces':total,'classes':final}))
