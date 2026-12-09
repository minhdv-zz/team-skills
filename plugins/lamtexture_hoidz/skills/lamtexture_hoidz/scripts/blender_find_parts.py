"""Find which mesh part is a visible object. Run through Blender MCP execute_blender_code (live scene) or `blender -b file.blend --python`.
Set BOX = (xmin,xmax,ymin,ymax,zmin,zmax) in BLENDER world coords (TextureCraft camera target is Y-up: TC (x,y,z) = Blender (x,z,-y)).
Prints name, face count, centre, size and per-face normal groups. Match by SHAPE + FACE COUNT, then verify in the live app from the user's angle:
- thin flat sheet (cloth/banner): many faces with identical normal; glass = one big quad; bars = thin faces
- loop/arc: two similar large dims, one small; twin parts mirrored across the model have equal face counts
- never classify from the object number (polySurfaceNNN names are meaningless)"""
import bpy
BOX = (-24, -18, 17, 22, 9, 19)
rows = []
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    vs = [o.matrix_world @ v.co for v in o.data.vertices]
    mn = [min(v[i] for v in vs) for i in range(3)]; mx = [max(v[i] for v in vs) for i in range(3)]
    c = [(a + b) / 2 for a, b in zip(mn, mx)]; d = [b - a for a, b in zip(mn, mx)]
    if BOX[0] < c[0] < BOX[1] and BOX[2] < c[1] < BOX[3] and BOX[4] < c[2] < BOX[5]:
        rows.append((o.name, len(o.data.polygons), [round(x, 1) for x in c], [round(x, 1) for x in d]))
result = {'parts': rows}
