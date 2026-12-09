import bpy, bmesh, sys, numpy as np
fbx, out = sys.argv[sys.argv.index('--')+1:][:2]
N=2048
COL={'ship_hull':(40,90,220),'ship_panel':(0,200,220),'ship_deck':(40,190,70),'ship_trim':(230,40,40),'ship_wood':(220,40,220),'ship_rope':(240,220,40),'ship_metal':(150,150,150),'ship_window':(255,255,255)}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx)
img=np.zeros((N,N,3),np.float32)
def fill(a,uv,col):
    xs=[p[0]*N for p in uv]; ys=[(1-p[1])*N for p in uv]
    x0=max(int(min(xs)),0); x1=min(int(max(xs))+1,N-1); y0=max(int(min(ys)),0); y1=min(int(max(ys))+1,N-1)
    if x1<x0 or y1<y0: return
    gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
    (ax,ay),(bx,by),(cx,cy)=zip(xs,ys); d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
    if abs(d)<1e-9: return
    w1=((by-cy)*(gx-cx)+(cx-bx)*(gy-cy))/d; w2=((cy-ay)*(gx-cx)+(ax-cx)*(gy-cy))/d; w3=1-w1-w2
    m=(w1>=-.02)&(w2>=-.02)&(w3>=-.02); a[y0:y1+1,x0:x1+1][m]=col
for o in bpy.data.objects:
    if o.type!='MESH': continue
    key=o.name; col=COL.get(key)
    if col is None: print('skip',key); continue
    bm=bmesh.new(); bm.from_mesh(o.data); uvl=bm.loops.layers.uv.active
    for f in bm.faces:
        uv=[l[uvl].uv for l in f.loops]
        for i in range(1,len(uv)-1): fill(img,[uv[0],uv[i],uv[i+1]],col)
    print(key, len(bm.faces))
im=bpy.data.images.new('uv',N,N,alpha=False); im.colorspace_settings.name='sRGB'
rgba=np.ones((N,N,4),np.float32); rgba[:,:,:3]=(img/255.0)[::-1]
im.pixels.foreach_set(rgba.ravel()); im.filepath_raw=out; im.file_format='PNG'; im.save(); print('saved')
