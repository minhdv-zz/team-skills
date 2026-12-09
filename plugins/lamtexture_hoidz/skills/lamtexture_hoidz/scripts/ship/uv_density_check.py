import bpy, bmesh, sys, math
fbx=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=fbx)
N=2048
def dens(obj,facefilter=None):
    o=bpy.data.objects[obj]; bm=bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); uvl=bm.loops.layers.uv.active
    a3=0; au=0
    for f in bm.faces:
        if facefilter and not facefilter(f): continue
        us=[(l[uvl].uv.x*N,l[uvl].uv.y*N) for l in f.loops]
        au+=0.5*abs(sum(us[i][0]*us[(i+1)%len(us)][1]-us[(i+1)%len(us)][0]*us[i][1] for i in range(len(us)))); a3+=f.calc_area()
    return a3,au,math.sqrt(au/a3)
print('DENS deck (all faces)',dens('ship_deck'))
print('DENS deck main (c.x>0.1,y<1.0)',dens('ship_deck',lambda f:f.calc_center_median().y<1.0))
print('DENS platform f241',dens('ship_trim',lambda f:f.index==241))
