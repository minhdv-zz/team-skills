# UV production reference

Evidence: one multi-object hard-surface project in Blender 5.x, verified by measurement in Blender. No user-confirmed final bake yet. Confidence is marked per item; unmarked items were reproduced and measured.

## 1. Seams

- Order: material boundaries, then hard edges (face angle above about 40° for bevelled hard-surface), then one cut for every closed ring, tube or closed shell.
- A closed ring/tube island with no cut folds when unwrapped. Cut it along the shortest edge path between its two boundary loops. A closed shell with no boundary needs a slit along a long edge path.
- Trade-off: a low angle threshold turns bevel strips into thin islands (3-5 px wide at 2048) and many islands; a high threshold keeps bevels attached but needs the ring cuts above and raises distortion. No threshold beyond the 40° starting point is validated (a 50° variant was tried once and rejected by the user without a stated reason).
- Do not judge island topology with V-E+F on shared mesh vertices (it misreports cut islands). Judge by the unwrap result: flipped faces, overlap, density spread per island.
- If the material groups share no vertices, no boundary seams exist; still verify `islands_mixing_materials == 0` with a union-find over non-seam edges (helper in section 10).
- Match seams to a reference mesh by geometric structure, never by vertex index. No verified procedure yet; ask the user.

## 2. Unwrapping

- Default: `ANGLE_BASED`, `fill_holes=True`.
- Folded or self-overlapping island: select only its faces (face mode, `use_uv_select_sync=True`) and run `MINIMUM_STRETCH`. Observed: fixed 8 of 9 such islands; `CONFORMAL` gave the same or worse overlap in the 5 cases tried (low confidence on the comparison). If it still overlaps, add a seam through the overlapping faces (for example split the island in half by BFS distance from one overlapping face) and unwrap again.
- To act on overlap: select the overlapping faces plus UV-flipped faces, then `bpy.ops.mesh.select_linked(delimit={'SEAM'})` to take the whole island, then `MINIMUM_STRETCH`. Overlap can exist with zero flipped faces, so do not select by flips alone.
- Stretch without overlap (closed ring island, density CV above about 0.2): split the island with a BFS cut (shortest edge path across the ring, about half its boundary distance) and run `MINIMUM_STRETCH`. Measured once: `MINIMUM_STRETCH` alone left CV unchanged; `ANGLE_BASED` and `CONFORMAL` gave identical folded output (cause not found); cut + `MINIMUM_STRETCH` gave CV 0.21 to 0.017 with no flipped faces. Medium confidence: one island, no bake.
- Unwrapping a selection moves that island and returns it at a different scale (observed about 15x). Repack afterwards, or rescale it back to its old centre and density.
- To try a method safely, save the layer with `uv_layer.data.foreach_get("uv", buf)`, run the unwrap, measure, and restore with `foreach_set` if it is worse.
- Existing UVs plus a local defect report: re-unwrap only the defective islands. Re-unwrapping and repacking everything was rejected by the user in this project. This applies to local defects; when the user asks for fewer islands or a different layout goal, merging islands deliberately is in scope (section 11), but say so first.
- Before overwriting UVs on a mesh the user has touched (including a request to "rearrange/repack"): back up the UVs (`foreach_get` to JSON) and diff against the current layout first; the user's layout is the baseline. Repack only the unique islands, keep deliberate stacks stacked, do not flatten to 0 overlap or uniform density. In one project a full repack to 0 overlap/even density was answered with "go back to the previous step" (reason not stated); the backup made the revert lossless.
- Exception: palette-lookup UVs (nearly every face has about zero UV area, so the UVs are colour lookups, not a layout) have nothing to preserve. Unwrap fully, keep the original UVs on the source mesh, and tell the user.
- Material split of a palette-textured reference: sample the palette at each face's UV, plot a histogram of the chosen feature (for example saturation) and confirm there is a gap between groups before choosing a threshold; compare against a render of the reference. Copy labels to the target by sorted vertex tuple and report mismatches (0 expected).

## 3. Packing and texel density

- Select all objects in Edit Mode, `uv.average_islands_scale()`, then one `uv.pack_islands(margin=0.004..0.005, rotate=True)` call so every object shares one atlas. The margin number does not mean the same gap in every `margin_method`: measured gaps and a calibration are in section 18.4 (`FRACTION` 0.002 = 9 px at 2048). If the texture is tiling and island orientation matters, use `rotate=False` and orient islands first (18.5).
- World-space density per face: `sqrt(uv_area / (face_area * sx * sy)) * resolution`, with `sx, sy` from `obj.matrix_world.to_scale()` (not `obj.scale`: a parent's scale is inherited). Report min / median / max per object. Equal density across objects needs equal world scales.
- Uniform density is the baseline. Surfaces that will use tiling/alpha textures or are prominent can be scaled up by factor k about their UV centroid before packing (pack keeps relative scale); binary-search k so the other islands keep a minimum density. In one project the user enlarged hero stone areas well beyond uniform (faces above 200 px/m: 24 to 148) and accepted more stretch. One project; ask rather than assume.
- `pack_islands` scales ALL islands uniformly to fit. After adding or splitting islands the whole atlas shrank by about 1% (Mainport, measured), so re-measure density everywhere and re-check hero assertions after every pack (SKILL.md rule 18).
- A larger margin lowers density. Report coverage and density together. If features are too small for the target resolution, propose a higher bake resolution instead of squeezing the layout.
- Islands narrower than about 6 px at the target resolution get almost no texels. Count and report them as a warning. Whether they cause bake aliasing was not confirmed.

## 4. Overlap detection (use both)

```python
import bpy, bmesh

def blender_overlap_faces(objs):
    # all objs selected, Edit Mode, sync select on
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='DESELECT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.uv.select_overlap()
    return {o.name: sum(1 for f in bmesh.from_edit_mesh(o.data).faces if f.select) for o in objs}
```

```python
import math
EPS = 2e-5   # about 0.04 px at 2048; touching along a shared edge is not overlap

def _proj(t, ax):
    d = [p[0]*ax[0] + p[1]*ax[1] for p in t]; return min(d), max(d)

def tris_overlap(t1, t2):          # separating-axis test on two UV triangles
    for tri in (t1, t2):
        for i in range(3):
            a, b = tri[i], tri[(i+1) % 3]
            ax = (-(b[1]-a[1]), b[0]-a[0]); l = math.hypot(*ax)
            if l < 1e-12: continue
            ax = (ax[0]/l, ax[1]/l)
            a0, a1 = _proj(t1, ax); b0, b1 = _proj(t2, ax)
            if a1 <= b0 + EPS or b1 <= a0 + EPS: return False
    return True
```

The two tools can report different face counts (observed 136 vs 98 on one atlas; not explained). Both must be 0 (on unique faces when stacks are deliberate, see below); a nonzero count from either means fix and recheck. The key rounding in the stack test below can split a pair that straddles a rounding boundary: compare with a tolerance of about 1e-4 if a pair looks misclassified.

Exception: when islands are stacked on purpose (section 11), run both tools on unique faces only (hide or exclude the copies) and expect nonzero results otherwise. Measured on the stacked tower (18.6): `uv.select_overlap` flagged exactly the exact-stack faces (700 + 96), so equality between its count and the exact-stack face count (`uv_qa.classify_pairs`) is a useful consistency check; partial overlap must stay 0.

Classify each overlapping pair: if `sorted(round(uv, 4) for the 3 vertices)` is equal for both triangles it is an exact stack (intentional, count faces/pairs); otherwise it is partial overlap (defect). One delivered layout: 2116 faces in exact stacks, 80 faces in partial overlap. Run in Object Mode, one object per call (tested on a 3.7k-face mesh):

```python
import numpy as np, collections

def classify_overlap(me, eps=2e-5, grid=64, tol=4):
    """Return (exact_stack_faces, partial_overlap_faces) as sets of face indices, active UV layer."""
    U = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get("uv", U); U = U.reshape(-1, 2)
    tris, fid = [], []
    for p in me.polygons:
        l = p.loop_start
        for k in range(1, p.loop_total - 1): tris.append(U[[l, l + k, l + k + 1]]); fid.append(p.index)
    Q = np.array(tris); fid = np.array(fid); lo, hi = Q.min(1), Q.max(1)
    cells = collections.defaultdict(list)
    for i in range(len(Q)):
        for gx in range(int(lo[i, 0] * grid), int(hi[i, 0] * grid) + 1):
            for gy in range(int(lo[i, 1] * grid), int(hi[i, 1] * grid) + 1): cells[(gx, gy)].append(i)
    def sat(a, b):                      # separating-axis test; touching along an edge is not overlap
        for t in (a, b):
            for i in range(3):
                d = t[(i + 1) % 3] - t[i]; ax = np.array([-d[1], d[0]]); n = np.hypot(*ax)
                if n < 1e-12: continue
                ax /= n; pa, pb = a @ ax, b @ ax
                if pa.max() <= pb.min() + eps or pb.max() <= pa.min() + eps: return False
        return True
    key = lambda q: tuple(sorted(map(tuple, np.round(q, tol))))
    seen, exact, partial = set(), set(), set()
    for ids in cells.values():
        for a in range(len(ids)):
            for b in range(a + 1, len(ids)):
                i, j = ids[a], ids[b]
                if fid[i] == fid[j] or (i, j) in seen: continue
                seen.add((i, j))
                if (hi[i] <= lo[j]).any() or (hi[j] <= lo[i]).any() or not sat(Q[i], Q[j]): continue
                (exact if key(Q[i]) == key(Q[j]) else partial).update((int(fid[i]), int(fid[j])))
    return exact, partial - exact
```

Use a grid hash over the triangles to limit pairs; compare triangles of different faces, inside one island and across islands. A pixel-raster check with an interior margin missed overlaps that both tools above found. Flipped-face counts also miss them.

## 5. Normals

- Closed component with negative signed volume is inverted. Open components give an unreliable sign. A ray-parity test gave false positives on kit-bashed shells that interpenetrate; do not use it there.
- Flipping a part's normals reverses loop order, so its UV signed area flips; mirroring its islands in U keeps the texture reading correctly from the new outside. One case only; not checked against a bake.
- Custom normals: `me.has_custom_normals`. Clear with `bpy.ops.mesh.customdata_custom_splitnormals_clear()` (Object Mode, object active). Maya's "unlock normals" most likely means this, but that reading was never confirmed: ask before acting.
- Removing custom normals changes shading and bake results. Do not combine it with other UV changes in the same step.

## 6. Blender MCP pitfalls

- In Edit Mode `uv_layers`, `vertices` and `polygons` data are empty or stale (observed `IndexError`). Leave Edit Mode before reading; use `bmesh.from_edit_mesh` when you must stay in it.
- Operators need the right active object and selection: deselect all, select the target, set `view_layer.objects.active`, then switch mode.
- Keep each call small: one full-atlas analysis per call. A script that re-analysed the atlas inside a loop timed out and had already applied part of its changes; after any timeout re-inspect the state before continuing.
- The user may edit the scene between calls (face count changed 626 to 627, objects unhidden, geometry transformed). Re-read counts and positions before assuming earlier state.
- Match faces between a mesh and its copy by the sorted tuple of vertex indices when vertex order is preserved. Matching by face centre failed once geometry had been transformed. Mesh copies with identical vertex/face counts collide in a dict keyed by counts: pick by another property (materials, name).
- Copy UV data with `foreach_get` / `foreach_set` on `uv_layer.data` ("uv") and `mesh.edges` ("use_seam"). `bpy.data.images.new` has no `generated_type` argument; set `image.generated_type` afterwards.
- In sync mode `bpy.ops.uv.select_all` selects every mesh face, so `pack_islands` also packs copies/unwanted faces. Select via mesh `p.select` flags only.
- After any Edit/Object mode round trip, re-fetch `me.uv_layers.active.data`; a stale handle silently writes nothing (observed max UV diff 0.8 after a "copy").
- Prints before an exception are lost in the MCP output: after an error, rerun the verification. `exec`'d helper source needs its globals (for example shared namespace objects) defined in the executing scope.
- Per-triangle arrays differ in length from per-face arrays; index through the triangle-to-face map before combining.
- When comparing with a user-fixed mesh, match faces by world-space centroid (within about 1 mm) + area (within about 3%) + normal dot above 0.98, using `matrix_world` (the fixed mesh may have another scale/rotation, be split into many child meshes, and have no seam data: build islands from UV connectivity). Expect topology changes (one case: 71% matched); index or vertex-order matching fails.
- A mesh name the user gives may not exist in the scene (renamed or replaced between sessions): list scene roots and hierarchies first and say which object you analysed.
- `bpy.ops.uv.unwrap`, `average_islands_scale`, `pack_islands(margin=, rotate=)` and `select_overlap` worked in Blender 5.2 with `use_uv_select_sync=True`.
- `bpy.ops.uv.export_layout(filepath=..., mode='PNG', size=(2048, 2048), export_all=True)` works in Edit Mode in 5.2: write to a temp path, view the image, delete it.
- Each MCP call starts a fresh namespace. To keep state (restore points, dry-run results) across calls use `bpy.app.driver_namespace`, and save UV restore points to disk (`np.savez` of the UV array, one file per step). Do not reuse short variable names such as `t` across `exec`'d helper sources (a timer variable was overwritten once).
- With duplicate object groups side by side, a side view of one group shows its neighbour: hide the other group before judging.
- Blender's Python has numpy but no PIL/matplotlib/scipy. Write PNGs with numpy + `bpy.data.images.new(...)`, `pixels.foreach_set`, `save()`, then `bpy.data.images.remove` (Image row 0 = v 0, so a raster indexed [v px, u px] needs no flip but shows v=0 at the TOP in most viewers; say so). A numpy software render that samples a stripe/checker from the UVs gives the stripe preview without adding any material to the scene (Miniport rope, 2026-11-19).
- `bpy.ops.mesh.reveal()` unhides faces the user may have hidden in Edit Mode: do not use it in a debug step. `uv.select_overlap` over all meshes: record selection, active object and `use_uv_select_sync`, restore all three afterwards (done in Miniport; scene state was left as found).
- Crash recovery (Linux, Blender 5.3, confirmed 2026-11-19): autosave is `/tmp/<blendname>_<pid>_autosave.blend`; `/tmp/quit.blend` is written when the LAST session quits or crashes and may be another file (it held Mainport) or an empty scene (0 meshes) after a later empty session. The `.blend` on disk can be a day old (Miniport.blend 98 KB vs autosave 1.4 MB). Inspect candidates headless without touching them: `blender -b FILE --python inspect.py` printing mesh count / face count / materials, pick by content and mtime, then open the winner with `nohup blender FILE &` after checking no Blender is running (`pgrep`), and tell the user to Save As a new name first. Anything after the last autosave is lost; say so.
- `export_scene.fbx` of 235 meshes took 47 s through the MCP call and returned normally; the scene's unsaved state is unchanged by it.
- `Cannot connect to Blender at localhost:9876` on a later turn means Blender was closed (seen after a day change). Do not wait: test scripts headless on synthetic primitives with `blender -b --factory-startup --python test.py` (this machine: `/home/nghialt/Desktop/DataHDD1/Blender-Setup/blender-5.3.0-linux-x64/blender`), keep test files in a temp folder, never open the user's scene file. A skill script can be loaded inside an MCP call with `exec(open(path).read())`.
- Framing a candidate for a screenshot: `bpy.ops.view3d.view_selected()` inside `bpy.context.temp_override(window=, area=, region=<WINDOW region>)`, then `space_data.region_3d.view_distance *= 1.6` to zoom out. This moves the user's viewport and changes the selection; restore the selection (all children of the group, group active) and mention the moved view. Selection, active object and mode were restored in Texture_grp; the viewport was not.
- (Level_5, 2026-12, all Verified from tool errors) `result = ...` MUST be a dict (a string or list raises "The `result` variable must be a dict" AFTER the code already ran, so check the state before re-running a side-effecting call); `return` at top level is a `SyntaxError`; there is no persistent namespace, rebuild helpers each call (or `exec` a skill script). A call that ran about 110 s still returned; guard long loops with a timer (about 80 s) and make them resumable.
- `mesh.uv_layers.active.pin` has length 0 until a pin exists, so `foreach_set` on it fails. Pin through bmesh in Edit Mode (`loop[bm.loops.layers.uv.active].pin_uv = True`), pack in the same session, clear the pins before leaving. Pack options in 5.3: `rotate_method` (ANY / CARDINAL / AXIS_ALIGNED), `pin`, `pin_method` (SCALE / ROTATION / ROTATION_SCALE / LOCKED), `shape_method`, `merge_overlap`.
- Local View (`Right Orthographic (Local)`) is a user setting: move the view only through `temp_override(area=, region=<WINDOW region>)` + `bpy.ops.view3d.view_axis(type='BOTTOM')`, save `view_rotation / view_location / view_distance / view_perspective` first and restore them (done in Level_5). A hand-made `view_rotation` Euler guess looked from the wrong side.
- Viewport checker without adding a material: put the generated grid image on the existing Image Texture node that feeds Base Color (Solid / Texture reads THAT node, not just the active node; with a stale texture on it you see the old image), remember the old image name (a Text datablock survives between calls), restore it afterwards, remove the temporary node, image and text, and set `shading.color_type` back to `MATERIAL`.
- The user's live selection is the Edit Mode bmesh selection of the object in `objects_in_mode`; `polygon.select` of the other objects is stale (it showed every face selected after my own pack). When the user says "this island / the face I am selecting", read it first, map it to its UV island with `uv_edge_islands`, say what you found, and afterwards restore the same face selection and mode.
- A scratch file Blender wrote in `/tmp` was not visible to the shell tool and was gone the next day: keep every file you need later (face lists, plans, restore points) in the project folder.
- When the live scene is closed (`localhost:9876` refused and `pgrep` shows other files) the unsaved work may be lost. To find out whether the work reached a later save, open that saved `.blend` READ-ONLY in a background Blender (`blender -b FILE --python check.py`, never save) and compare UVs with your restore points; this is the only case where opening the user's file is acceptable.

## 7. Restore part of the scene from the saved file

`bpy.data.libraries.load` refuses the currently open file, and File > Revert would drop unsaved work. Copy the saved file to a temporary path first:

```python
import bpy, shutil
tmp = r"C:\path\outside_project\_tmp_saved_copy.blend"
shutil.copy2(bpy.data.filepath, tmp)
with bpy.data.libraries.load(tmp, link=False) as (src, dst):
    dst.meshes = list(src.meshes)
loaded = [m for m in dst.meshes if m]          # new names get suffixes
# pick `old` from `loaded` by a distinguishing property, then:
lo, lc = old.uv_layers["map1"], cur.uv_layers["map1"]
buf = [0.0] * (len(lo.data) * 2)
lo.data.foreach_get("uv", buf); lc.data.foreach_set("uv", buf)
sb = [False] * len(old.edges)
old.edges.foreach_get("use_seam", sb); cur.edges.foreach_set("use_seam", sb)
if old.has_custom_normals:
    cur.normals_split_custom_set([tuple(c.vector) for c in old.corner_normals])
cur.update()
# then remove only the temporary meshes you loaded, and delete tmp
```

Check first that vertex positions of `old` and `cur` match (max difference near 0) and that vertex, face and loop counts are equal.

## 8. Common failure patterns

| Pattern | Cause | Do instead |
|---|---|---|
| "No overlap" reported, user still sees it | self-written check, interior-margin raster, island-vs-island only | Section 4: both tools |
| Folded island with no flipped faces | overlap inside one island | Section 2 ladder |
| Whole atlas redone for a local defect | no scope limit | Fix islands only; keep a restorable copy |
| Layout flattened to 0 overlap / even density on a user-edited mesh | treated deliberate stacks and hero boosts as defects | Section 2: back up, diff, repack unique islands only |
| Wrong state assumed | user edited scene live | Inspect first |
| Tool call timed out, state unknown | loop of heavy analyses | Small calls; re-inspect |
| Claimed an AO artefact fixed | no bake | State what was measured; ask for a bake |
| Reported UV "checked" from numbers only | layout and checker never viewed | Section 10: view layout and checker, list unseen areas |
| Sail back face larger than the front (user caught it) | hero priority not asserted after repacks; "front" inferred | SKILL.md rule 18: numeric assertion, define front by normal, re-run after every pack |
| ABF/LSCM used to fix stretched tubes | passes anisotropy test, crushes density (CV 0.14 to 0.34-1.28) | Section 14: isometric unfold, check per-face density spread |
| Stacking default applied where the user forbids overlap | skill default over project policy | SKILL.md rule 17: state the policy first, unique UV per face |
| Rope looks like a few tiny squares, stripes invisible (user report, ~4 px/unit) | old UV: instance-shared, scattered islands, not strips | Section 16: strip UV, density at least the target, own island per rope |
| Free area is large but a long strip will not fit | channel width, not area, is the limit | Section 16.3: report needed vs free, highest density that fits, offer ring cut, never go below target |
| Exact test says 0 overlap, `select_overlap` flags faces of an unfolded island | projected non-planar quads: shared vertex differs ~0.04 px | Section 16.4: `snap_corners`, rerun both tools |
| Faces with negative UV area right after a tree unfold | neighbour has reversed winding, unfold reflected it | Split such faces into their own mirrored islands (`split_negative_faces`); the winding defect is in the mesh, tell the user |
| Components listed by the user come out merged | vertex-connected search | Edge-connected components (SKILL.md rule 25) |
| Staircase seam on a wrapped tube | plain BFS lift | Two-phase BFS (section 16.1) |
| 1416 islands for a floor of 217 (user complained again) | blanket hard-edge seam pass at 40 deg | Section 15, rule 19: tree unfold per object, accept only if valid, else keep old layout |
| Black AO on repeated parts (planks) | identical objects share one UV rectangle, or shells stacked inside one object | Section 17.1: own island per part, shelf slot before `merge_overlap=True` pack |
| Identical parts re-glued after the fix | `pack_islands(merge_overlap=True)` merges islands that overlap in its INPUT | Park each part on its own shelf slot first (section 17.1) |
| "Good" UV objects were windows and a flag | kept/redone by a coarse metric screen, never identified | SKILL.md rule 27: identify by screenshot or nearest centre |
| False overlap on a concave n-gon | fan-triangulated test | `mesh.calc_loop_triangles()` (section 15) |
| Said 17 hand-made objects, 16 were | count from memory | Count from data, then report |

## 9. Troubleshooting

- Island still overlaps after `MINIMUM_STRETCH`: add a cut through the overlapping faces and unwrap again; repack (everything on your own fresh layout; unique islands only if the user has edited it, section 2); re-run both overlap checks.
- Density spread inside an island above about 0.3 (coefficient of variation): inspect for rings or saddle vertices (interior vertex with angle sum well above 360°) and cut.
- Islands touch after repack: raise the margin slightly or shrink the touching islands a few percent about their centres, then recheck at a resolution above the target.

## 10. Visual QA and island helper

Checker: `img = bpy.data.images.new("T_Checker", 2048, 2048); img.generated_type = 'COLOR_GRID'` (sRGB), Image Texture node into Base Color on every material slot that is used. View from front, back, top and underside/inside (or more), at material shading. Squares must look square and equal in size across parts; list every area you did not see. Export the layout (section 6) and look at it for thin islands and empty space. This is a check, not a bake: it does not prove bake quality.

Islands and per-island density CV (union-find over non-seam edges; run in Object Mode, one object per call):

```python
import bpy, bmesh, math

def islands_and_cv(obj, res=2048):
    me = obj.data; uvl = me.uv_layers.active.data
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    par = list(range(len(bm.faces)))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for e in bm.edges:
        if not e.seam and len(e.link_faces) == 2:
            par[find(e.link_faces[0].index)] = find(e.link_faces[1].index)
    sx, sy, _ = obj.matrix_world.to_scale()
    dens = {}
    for f in bm.faces:
        uv = [uvl[l.index].uv for l in f.loops]   # loop.index is the mesh loop index after from_mesh
        a = 0.5 * sum(uv[i][0]*uv[(i+1) % len(uv)][1] - uv[(i+1) % len(uv)][0]*uv[i][1] for i in range(len(uv)))
        if f.calc_area() > 0:
            dens.setdefault(find(f.index), []).append(math.sqrt(abs(a) / (f.calc_area()*sx*sy)) * res)
    bm.free()
    out = []
    for k, v in dens.items():
        m = sum(v)/len(v); sd = math.sqrt(sum((x-m)**2 for x in v)/len(v))
        out.append((k, len(v), m, sd/m if m else 0))
    return out   # (island id, faces, mean px/m, CV)
```

Mixed-material check: group `f.material_index` by `find(f.index)`; any island with more than one value is a defect.

## 11. Distortion metric, island reduction and stacking

Evidence: one hard-surface tower, measured in Blender 5.2; no bake, no 3D checker review after stacking. The user's own corrected UV kept the stacked layout (islands 420 to 402), so stacking was not rejected.

**Stretch metric (confidence high).** CV of density misses stretch in one direction. Per triangle, build the 3D edge frame (x = e1/|e1|, y = orthogonalised e2, using world coordinates), solve the 2x2 Jacobian J of the 3D-to-UV map, take singular values s1 >= s2. Anisotropy = s1/s2, density = sqrt(s1*s2) * res. Weight by 3D area; report % of area with anisotropy above 1.25 and above 1.5, and density min/median/max. Keep per-triangle arrays separate from per-face arrays. Code (Object Mode; tested on a 3.7k-face mesh: reproduced aniso above 1.25 on 2.59% of area, above 1.5 on 0.62%, density 56/96/530 px/m):

```python
import numpy as np, math

def face_stretch(obj, res=2048):
    """Per face: (max anisotropy s1/s2, density px/m, 3D area m2). World coordinates, active UV layer."""
    me = obj.data; M = obj.matrix_world
    co = np.array([(M @ v.co)[:] for v in me.vertices])
    U = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get("uv", U); U = U.reshape(-1, 2)
    lv = np.empty(len(me.loops), int); me.loops.foreach_get("vertex_index", lv)
    out = []
    for p in me.polygons:
        ls = list(range(p.loop_start, p.loop_start + p.loop_total)); vs = co[lv[ls]]
        an, dens, area = 0.0, [], []
        for k in range(1, len(ls) - 1):
            e1, e2 = vs[k] - vs[0], vs[k + 1] - vs[0]; l1 = np.linalg.norm(e1)
            if l1 < 1e-12: continue
            x = e1 / l1; y = e2 - x * (e2 @ x); ly = np.linalg.norm(y)
            if ly < 1e-12: continue
            B = np.array([[l1, e2 @ x], [0.0, ly]])                       # triangle in its 2D frame
            D = np.array([U[ls[k]] - U[ls[0]], U[ls[k + 1]] - U[ls[0]]])  # same edges in UV
            s = np.linalg.svd(np.linalg.solve(B.T, D).T, compute_uv=False)
            if s[1] > 1e-12:
                an = max(an, s[0] / s[1]); dens.append(math.sqrt(s[0] * s[1]) * res); area.append(0.5 * l1 * ly)
        out.append((an, np.average(dens, weights=area) if dens else 0.0, sum(area)))
    return out   # area-weighted % of faces with an > 1.25 / > 1.5
```

Anisotropy alone is not enough: also report the per-face density spread (CV, and the fraction of faces below about 5 px/m). ABF/LSCM passed the anisotropy test while crushing density (section 14).

**Fewer islands (medium-high).**
- Floor = number of connected shells within one material; report achieved count vs floor.
- Cut cone singularities (vertices with angle sum far from 360) instead of cutting along long straight lines.
- Merge a small island into a neighbour only if the merged unwrap has no flips/overlap and anisotropy and density do not worsen beyond a strict tolerance; otherwise revert that merge (keep a saved copy of UVs).
- One project: reached 314 islands against a floor of 235.

**Stacking identical/mirrored islands (high for measurement, none for bake).**
1. Bucket islands by (material, face count, vertex count); keep pairs with equal 3D area (about 1e-3 relative).
2. Per pair, take two anchor vertices per island whose distances to the island centroid are distinct (so the choice is unambiguous), build frames FA, FB; rotation R = FA * S * FB^T, with S = diag(1,1,-1) for a mirror. Verify a nearest-vertex bijection within about 1e-3 of the bounding diagonal.
3. Map faces with an orientation-agnostic pool (prefer the reversed cycle for mirrors, same cycle otherwise). Matching by winding alone fails on twin/double faces (opposite-winding faces on the same vertices; 17 flips seen).
4. Copy UV through a (face, vertex) to loop map, then copy seam flags. Copies of mirrored or reversed-winding parts have negative UV area by design.
5. Verify: copy-vs-representative UV difference 0, overlap among unique faces 0, flips among unique faces 0.

**Bake caveat (reasoned from how baking works; no bake was run).** Stacked UVs break AO, curvature, thickness, position, world-space normal and lightmaps; flat base colour and tangent-space normal mostly survive. Tell the user; propose a second non-overlapping UV set for bakes. A mirrored copy also mirrors baked directional detail.

**Do not (low value).** Spending effort cleaning seams when the delivered mesh does not keep them (the user's final mesh had 0 seams, only sharp edges): ask first.

## 12. Density raise on a stacked layout; Gate vs Gate.001 (2026-11-11)

Evidence: gate mesh, Blender 5.2, measured; no bake. High for the measurements, Med for the causes.

| Metric | Mine (`Gate`) | User (`Gate.001`) |
|---|---|---|
| faces / tris | 1393 / 586 | 1143 / 430 |
| unique faces (after stacking) | 454 | 359 |
| unique outward 3D area | 18.2 m2 | 11.2 m2 |
| area-weighted density | 309 px/m | 450 px/m |
| atlas coverage | 59.5% | 76% |
| seams marked | 1185 (41% of edges) | 0 |

Cause (likely, not isolated by measurement): the gap came from geometry (extra intersecting parts, deep embedded decoration, over-detail) plus less stacking, not from packing quality. Repacking harder cannot fix that.

Density raise procedure that worked (low islands 38 -> 0 at 278 px/m with all checks passing):
1. Back up UV (`foreach_get` to JSON) and keep per-face representative/copy maps.
2. Scale each low island's unique-face loops about its bbox centre by k = target/density.
3. Select unique faces only, face mode, `pack_islands(rotate=False, scale=False, merge_overlap=False, margin_method='ADD', margin=0.002, shape_method='CONCAVE')`.
4. Copy faces take the representative's UV by matching old-UV coordinates (round 5 dp); mirror copies keep reversed winding.
5. If the pack overflows 0-1, lower the target step by step (330 -> 300 -> 278 here) until it fits with margin; do not accept overflow.
6. Re-run both overlap checks on unique faces, flips, density min/median/max, island gap raster.

Order of work for a new asset: geometry gate -> stack mirror sides -> pack with unique-area budget -> density raise only if still needed.

## 13. Optimisation attempts: straightening, rollback, pack pitfalls (gate, 2026-11; measured, no bake)

- **Measured no-change outcome (confirmed).** A UV optimisation request was first measured only (51.4% coverage, 38 islands at 150-250 px/m, padding wide), then a diagonal-rotate and a margin-0.006 repack were tried and fully rolled back: before = after, benefit ~0, risk higher. Cause (confirmed): a twisted ribbon face (~1:220) collapsed the pack scale; excluding it left 10-44 overlap pairs. What landed later was deleting that face and the zero-area faces, then the density raise in section 12 (coverage 51.3% to 59.5%).
- **Straightening evidence.** Only 1 long diagonal island was found (-35.8 deg) and it was not rotated. `MINIMUM_STRETCH` lowered density CV 0.473 to 0.188 but left anisotropy above 1.25 on about 99.6% of area, so not a clear win; `CONFORMAL` produced flips and overlap. One mesh only: rule is "measure CV and anisotropy before and after, keep only if both do not worsen", not "never straighten".
- **Pack pitfalls (confirmed).** `pack_islands` needs face-select mode (vertex mode gave 1866 false overlaps); read/write UV in Object mode only; huge values like -1e24 can be copy loops before stack maps are reapplied, not a real explosion: reapply, then re-measure.
- **When the user edits geometry (confirmed).** Remap UV from the backup by vertex coordinates plus material, never by index; verify face-by-face (max error 0 over 1399 faces) before saying "same as backup".
- **Unverified.** Whether the original layout was suboptimal beyond the density raise, whether stacking affects bakes, whether a palette-atlas constraint applies to this project (none seen).

## 14. Stretch repair by isometric unfold and bisect (Mainport, 2026-11; measured in Blender 5.2, no bake)

Evidence: 334-mesh scene, UV target 2048, zero-overlap policy. High for the measurements below, medium for generality (one scene). Algorithm only for the recursive bisect; the working scripts are tied to that project's namespace and are not shipped here. The spanning-tree unfold with overlap-driven cuts (a simpler relative, section 15) is shipped as `references/tree_unfold_uv.py`.

**What worked**
- Isometric spanning-tree unfold: place faces one by one across a spanning tree of the island, preserving 3D edge lengths. Gave anisotropy about 1.0 and uniform density (about 21.4 px/m) on tubes, poles and similar developable islands. 45 islands fixed (38 with at most 3 cuts, 7 with 7-12 cuts). Measured: area with anisotropy above 1.5 went 10.24% to 3.87%; faces above 3 went 594 to 368; island count unchanged.
- Recursive BFS bisect for non-developable bulbs: split the island, unfold each piece isometrically, and recurse until each piece unfolds with at most 3 cuts and no self-overlap. Six large islands split: islands 918 to 955, area above 1.5 went 3.87% to 2.52%, faces above 3 went 368 to 274.
- Dry-run every split and store the result; apply only the splits that pass. Of 30 dry runs, 6 were applied.

**What failed**
- ABF/LSCM on the same islands passed the anisotropy test but crushed density: per-face density CV went 0.14 to 0.34-1.28, some faces fell to 0.5 px/m, and tiny faces collided under a 1/8192 UV key. Always check per-face density spread, not only anisotropy.
- A split was rejected when it raised max anisotropy (Mesh.126: 26.6) or left one-face pieces. An unfold needing 63 cuts (Mesh.157) was skipped as too fragmented.

**Acceptance for a split or unfold:** no overlap (both tools, SKILL.md rule 8), anisotropy and density spread no worse, islands added reported, geometry unchanged (vertex/face counts and positions). Cuts raise the island count and the user also complains about fragmented UVs: say so before applying.

**Placing changed islands:** put them on a scratch shelf (u at or above 3, gap about 0.004) so `pack_islands(merge_overlap=False)` does not glue them to old islands, then pack everything once. Pack call used: select all meshes, edit mode, face select, `uv.pin(clear=True)`, `uv.pack_islands(udim_source='ACTIVE_UDIM', rotate=False, scale=True, merge_overlap=False, margin_method='SCALED', margin=0.001, shape_method='CONCAVE')`. Re-measure afterwards (section 3).

**Reversed faces under a zero-overlap policy:** islands with all faces negative were mirrored about their own bbox centre (39 islands), turning `neg_faces` 106 into 0 with overlap still 0. UV only; 3D normals untouched. Not baked.

**Hero faces (sail front/back):** after the stretch work the sail's front and back were swapped in size until the user pointed it out. The fix was to swap the scale of the two islands, repack and re-verify; "front" was taken as the face with normal -Y (island 3 got 39.35 px/m, 1.86x the median) and that was an inference, not a user statement. Use SKILL.md rule 18.

**Not verified:** bake, 2 px padding, checker render, about 24 smaller islands whose dry-run splits were not applied.

## 15. Fewer islands by tree unfold; flags and equal density (Texture_grp, 2026-11-18; measured in Blender 5.3, no bake)

Evidence: 235 meshes (about 7.5k faces, about 7600 m2 unique area), one 2048 tile, user hand-made UVs on 16 objects kept. High for the numbers, medium for generality (one scene).

- **Baseline mistake:** blanket seams at angle above 40 deg gave 1416 islands for a shell floor of 217. The user pointed out fragmentation again; this is a standing preference (SKILL.md rule 19).
- **Later refinement (section 18.5, Watchtower 2026-11-20):** the greedy cut rule below (largest angle on the path) shattered an 8-sided pole into 8 single-face islands; look-ahead cuts, random-tree retries and a height split of assemblies fixed it (`gravity_unfold_uv.py`). For tiled textures the island orientation also matters (gravity frame).
- **What worked** (code: `references/tree_unfold_uv.py`: `unfold_with_cuts`, `quality`, `overlap_pairs`, `uv_island_count`, `shell_count`): per object, a Prim maximum spanning tree on the face-dual graph with weight = dihedral angle (cut the sharpest edges), each face placed rigidly across its tree edge (rotation only; reflect only if the neighbour winding is inconsistent). Components = shells. Set UVs directly with `foreach_set`, seams = non-tree manifold edges. On overlap: take the first overlapping triangle pair, walk the tree path between the two faces, forbid (cut) the largest-angle edge on it, rebuild; repeat up to about 25 (150 for big non-developable shells). Try random tree weights (up to 40) before cutting.
- **Acceptance per object:** overlap 0 (loop-triangle test), negative faces not above baseline, area share with anisotropy above 1.5 not above baseline + 0.03, density CV not above 1.5 x baseline + 0.05, min/median density not below min(0.3, 0.8 x baseline), and fewer islands than before; otherwise restore that object's old UVs and seams (saved per object).
- **Result:** 174 of 217 objects accepted; islands 1416 to 472 (floor 217), whole scene 1531 to 587; coverage about 27% to 46.9%; area with anisotropy above 1.5 5.4% to 3.3%. A plain seam threshold sweep (175, 100, 80, 65 deg) accepted only 61 objects: closed boxes and tubes need tree cuts.
- **Overlap test pitfall (confirmed):** triangulating n-gons as a fan gives false overlaps on concave n-gons. Use `mesh.calc_loop_triangles()`. After that the exact-stack test needs a nearest-vertex match (about 3e-5), not rounded sorted coordinates, once islands are small.
- **Equal density and boosted objects:** `average_islands_scale` on the objects you are re-unwrapping only; scale each hand-made stack group as one unit about the group's bbox centre so exact stacks stay exact (stack counts unchanged: 1271, 320, 63 faces); scale boosted objects (flags, 8x) about their own centre, park every group on its own shelf (u 3 and above), then one `pack_islands(merge_overlap=True, rotate_method='ANY', shape_method='CONCAVE', margin=0.003, margin_method='SCALED')`. Achieved flag density 100 px/m against 12.6 px/m median. CONVEX instead of CONCAVE dropped coverage 46.9% to 38.2% and fixed nothing.
- **Open:** 5 faces still overlap after the final pack (flag `polySurface280` face 0 against small islands of `polySurface566` in the torn edge notch; `polySurface360` against `polySurface504`). Blender's `select_overlap` flags `280` (2), `360` (2), `504` (1). Cause not found; CONVEX packing gave the same 7-face result, so it is not the pack shape. Not verified: bake, checker render, 43 objects kept at their old layout.
- **Identifying objects from a screenshot:** project object bbox centres into the viewport with `location_3d_to_region_2d` and take the nearest to the pixel; frame candidates with `view3d.view_selected` and screenshot. Flat 1-face planes were windows and a roof pane, not flags; the flags were a wavy 18-face sheet and a 24-face torn banner.

## 16. Rope / tube / coil strip UV and packing into the free area (Miniport rope, 2026-11-19; measured in Blender 5.3, no bake)

Evidence: 235 meshes, 7465 faces, one 2048 tile, `map1`, objects scaled 0.01 under an empty (use `matrix_world`). Task: re-UV 41 rope components (2434 faces, 502 world units2) so a texture agent could paint twisting strands; the old rope islands were instance-shared and gave about 4 px/unit. Everything below was executed and read back unless marked NOT VERIFIED. Working code (tested on the same scene: 283 gives 1 strip of 60 faces 11.64 x 1.79, matching the applied result): `references/rope_strip_uv.py`.

**16.1 Method**
- Classify each component by topology, not by name: all-quad tube/hoop/coil (`grid`), long straight tube with a ragged end cluster (`cyl`), anything else such as clamps (`generic`). Edge ring structure: 12-around x 6 stations coils, 10 x 9 drum hoops (80 quads + two 10-gon caps), 8-10 sided straight tubes with 20-27 tiny tris/quads at one end.
- `grid`: lift quads to integer (a,b) by BFS across edges (handles reversed neighbour winding). Do the BFS in two phases (along b, then along a from the whole column) so the wrap-around cut is one straight line; a plain BFS gave a staircase seam (284: 13 columns for 12 quads). Cell widths = mean 3D edge length per index, so u,v are in world units. u = the longer direction, then flip v if the summed UV area is negative.
- `cyl`: body = faces spanning at least half the tube length (includes pentagons with a T-vertex, which a grid cannot take); u = axial coordinate on the SVD axis, v = BFS-unwrapped angle x mean radius.
- Everything else (caps, knots, clamps): isometric face-unit tree unfold, lowest dihedral first, a face that would overlap its island starts a new island, edges shared by 3+ faces are never crossed. Knot clusters became 1-19 small islands each (360_2: 19).
- Measured: 41 components gave 104 islands (39 rope strips, 65 caps/knots/clamp islands); the 13 identical 82-face hoops (12 in one object + 1) and the 4 identical coil pairs were NOT stacked or shared (unique island each, see 16.3).

**16.2 Density and orientation**
- Per-face density = sqrt(UV area / 3D area x scale^2) x 2048. With nominal 20 px/unit: min 17.77, p5 18.83, median 20.03, area-weighted mean 20.34, max 25.53; 52.3% of faces at or above 20. Per-rope medians 19.6-20.5.
- Cause of the spread: bent coils. Rows nearer the bend and the rows between quads differ (ratio 0.89-1.28 of nominal); a rectangle cannot follow. Hoops and straight tubes are tight (0.98-1.04).
- All 2434 faces ended with positive UV area (0 flipped after splitting two reversed-winding faces into own islands). A diagonal stripe texture ran with the same handedness on every rope in the numpy preview. NOT VERIFIED: that rope normals point outward (strip orientation follows mesh winding).

**16.3 Packing into the free area (workflow that worked)**
1. Back up all UVs (`np.savez`), then raster every non-scope triangle at 4096, downsample to 2048, dilate by the gap (3 px), block the border. Free before: 58% raw, 41% after dilation.
2. Rectangles = island bbox x density + gap, 90 degree rotation allowed, longest first, best fit (fewest free pixels in a 12 px ring around the candidate, integral image for the free-window test). First-fit top-left was clearly worse (6 failures at 20 px/unit, gap 4).
3. Results (unique islands): gap 4: 3 strips fail at 20; gap 3: 0 fail at 20, 5 fail at 21, 8 at 22, 10 at 23; gap 4: 12 fail at 24, 18 at 28. Sharing identical copies (13 hoops + 4 pairs) did not help (8 fail at 23): the limit was the long coils (about 220-240 px x 33 px), not area. Splitting the 22 strips longer than 8 units into two halves (ring cut mid-rope) fitted at 22.5 (needed for min 20) but fails at 26 and 30. 5 random restarts at 22.5 gave the same 8 failures. Used: 20 px/unit, gap 3 px, 50 of 104 islands rotated, rope area 4.97% (6.2% with gaps), free after 54.5% raw.
4. Write only the scope loops with `foreach_set`, then read back: 9833 loops written in 28 objects, 0 loops changed outside the scope, face count 7465, vertex positions untouched.

**16.4 Overlap results and the snap fix**
- Exact triangle test (grid hash 256, eps 2e-5): 0 rope-rope pairs, 0 rope-other pairs (740 bbox-overlapping rope-other candidates were all disjoint).
- `uv.select_overlap` over all 235 meshes: first 22 rope faces flagged in 3 ragged-end objects, though measured penetration was at most 0.0001 px. Snapping corners of one 3D vertex within 1e-4 unit did not help (58 corners at the end still unsnapped); the mismatch was 0.002 unit, so tolerance 0.03 unit (max move 0.017 unit = 0.33 px) gave 0 flagged. The scene total stayed at 647 flagged faces elsewhere (pre-existing, not in scope).
- Faces that are one face apart in the same island can still touch at a vertex; only coincident coordinates avoid the flag.

**16.5 Layout and preview without touching the scene**
- Layout PNG: rope colour per component over the other islands in grey, saved by numpy + `bpy.data.images` (see section 6). Stripe preview: numpy raster of the rope faces from three view angles, colour from a diagonal stripe + checker evaluated on the interpolated UV.
- Both images were looked at; the stripe preview covered 283 (coil), one 566 hoop, 539 (drum) and 360_0 (tube with knot). NOT SEEN: the other 37 components, the underside of the drums.

**16.6 Export and handoff**
- New FBX name only (`Miniport_uv3_rope.fbx`; existing files not overwritten): `export_scene.fbx(use_selection=False, object_types={'MESH'}, axis_forward='-Z', axis_up='Y', global_scale=1.0, apply_unit_scale=True, add_leaf_bones=False)`. Size 2.28 MB vs 2.29 MB for the previous export; the scene stayed dirty and unsaved, and the report said so.
- Report needed vs free area, highest density that fitted, per-face min/p5/median/max, the 22.5 option with ring cuts, and what was not tested (see 16.7).

**16.7 Not verified / no data**
- No bake, no real paint test in TextureCraft, no Unity import check, no normal/AO/roughness/metallic maps, no hand-painted workflow in this session: nothing here is a procedure for those.
- Arbitrary-angle rotation in the diagonal channels of the old layout was not tried (the user allowed 90 degrees only); it would probably raise the density that fits.
- The 22.5 split option was only dry-run for fit (no UV written, no overlap check, no preview).
- Whether the seam (one straight line per rope, placed wherever the BFS seed ends) is visible in a final texture was not checked.

## 17. Texture_grp follow-ups: unstacking planks for AO, which UVs to keep, density budget, one material (2026-11-18/19; Blender 5.3, no bake)

Evidence: same 235-mesh scene as sections 15-16 (7465 faces, 0.01-scaled children of an empty, one 2048 tile). Everything marked done was read back; nothing was baked by the agent.

**17.1 Unstacking identical parts for an AO bake (done, bake NOT run)**
- Report (user, with a screenshot): AO bake black on the wooden planks under the house. Found: 10 plank objects (9 faces, about 2.5 x 20.3 x 1.6 m world) with identical UVs (max UV difference 0), 2 more planks (10 faces) in the same rectangle, and the front walkway object (65 faces, 7 shells) whose shells were stacked on each other (63 of 65 faces in exact stacks). The objects were identified by selecting candidates and looking at the viewport.
- Steps that worked: (1) back up all UVs (`np.savez`); (2) keep each plank's own UV shape and translate each object to its own shelf slot (u from 3, gap 0.05) so the pack cannot glue them; (3) walkway: tree unfold (`tree_unfold_uv.py`) gave 7 islands, 0 overlap, 0 negative faces, anisotropy 0, then rescale to the planks' density (12.51 px/m); (4) one `pack_islands(rotate=True, rotate_method='ANY', margin=0.003, margin_method='SCALED', merge_overlap=True, shape_method='CONCAVE')` over all meshes.
- Why the shelf step: with `merge_overlap=True` the pack treats islands that overlap in its input as one block, so identical planks left in place stay stacked after the pack.
- Result: no plank object in the overlap test (exact or partial); density planks 12.1-12.3 px/m, median 12.1, flags 97.2; coverage 46.9% to 43.9%; islands 587 to 586.
- Left on purpose (user asked about planks only): exact stacks in `polySurface566` (1271 faces), `567` (320), `554` (106), probably the round posts; they will bake black the same way if they matter. Left from before: 7 partial-overlap faces (566: 3, 360: 2, 504: 1, 280: 1), cause not found (section 15).
- NOT VERIFIED: that the AO bake is now clean; whether the black patches at the torn awning edge in the screenshot come from the 360/504 pair (those two objects were not identified visually).

**17.2 Deciding which existing UVs to keep (done; screening is a heuristic)**
- Screen that matched the user's hand-made UVs (16 objects): lies outside the default tile, density 98-272 px/m (against about 30 for the generated layout), no zero/negative faces, density CV below 0.2, many exact stacks. After repacking, a diff against the backup of these objects was 0. Scale a hand-made stack group as one unit (one factor, one centre) so exact stacks stay exact; counts stayed 1271 / 320 / 63.
- The same screen inside the old tile named `polySurface280`, `396`, `436` "good". `396` and `436` are single-face planes (a roof pane, a window); `280` is the torn banner flag, a concave n-gon that still overlapped small islands after the repack. A metric screen selects candidates; it does not identify objects (SKILL.md rule 27).
- Hero object found by position: project every bbox centre with `bpy_extras.view3d_utils.location_3d_to_region_2d` and take the nearest to the pixel read from the user's screenshot (flag 280 came out 10 px away; next candidate 59 px). The other flag (`289`) was found by viewing a 18-face wavy sheet near the pole top.

**17.3 Density budget (arithmetic, then measured)**
- Texel density ceiling for uniform density: `px_per_m = res * sqrt(coverage / unique_area_m2)`. With 7588 m2 unique area and 2048 px that is 23.5 px/m at 100% coverage; measured median 12.1-12.6 at 43.9-46.9% coverage with two flags boosted 8x (flags ended at 97-100 px/m).
- The generated layout before the work looked denser (about 30 px/m) only because everything overlapped (sum of UV areas 1.34 tiles). Offer, do not apply unasked: 4096 px, or area-weighted density (large flat roofs lower, details higher).
- Boost factor for a painted hero object: 8x gave about 340 px for a 4.4 m wide flag; larger (12-16x) shrinks everything else by the square root of the extra area. Report the achieved px/m per boosted object.

**17.4 Collapse to one material (done and read back)**
- Starting state: 235 meshes, one DATA-linked slot each, all `lambert1`, all `material_index` 0, no shared mesh data, name `M_Miniport` free. New material, `use_nodes=True`, Principled BSDF Base Color 0.8 grey, Roughness 0.7; `me.materials.clear()` then `append`; `p.material_index = 0` for every polygon. Read back: users 235, slots 1 per object, UV layers 1 per object, `lambert1` users 0 (left in the file until a save purges it). Recipe: SKILL.md.
- No texture is attached; the node setup is the plain default until the user's painted maps arrive (colour spaces: rule 2).

**17.5 Caveats and mistakes worth not repeating**
- Island count is not paintability: the tree unfold gives one island per shell with every non-tree edge as a seam, so a UV sphere or icosphere comes out as one island with a very long seam, and star/X-shaped islands waste bounding box (coverage 46.9% at best here). Seam length and seam visibility on painted assets were NOT measured.
- Tests of the shipped script (headless Blender 5.3, synthetic primitives at scale 0.01): cube, cylinder, cone, icosphere (80), UV sphere (288), grid: 1 island, 0 cuts, 0 overlap; torus (128 faces) needed the cut loop: 80 cuts, 5 islands, 0 overlap. Not tested on the scene's n-gon-heavy meshes after the Blender connection dropped.
- Mistakes of this session: a blanket 40 deg seam pass (rule 19); a fan-triangulated overlap test on concave n-gons (section 15); a hand-made object count said from memory (16, not 17); islands re-glued by `merge_overlap=True` until each part had its own shelf slot.
- Not covered by this session (no data): Unity import, normal/roughness/metallic bakes, hand-painted workflow, palette colour mapping, UV padding checked against a bake.

## 18. Watchtower: gravity-oriented unfold for tiled textures, weld, pack margin, C4 stacking, flag, hand-off (2026-11-20; Blender 5.3 over the MCP, no bake, no engine import)

Evidence: one tower (`GEO-tower` 828 v / 725 f / 1304 tris, 57 shells, 92.56 m2, identity scale) and one flat flag (`GEO-flag` 124 quads: 48 front, 48 back, 28 rim, 3.33 m2), one 2048 atlas, layer `UVMap`, texture planned as tiling brick/wood blocks painted in TextureCraft. Everything marked Verified was read back from Blender or from a raster of the UVs; the numbers are from this one asset. Code: `references/gravity_unfold_uv.py`, `orbit_stack_uv.py`, `uv_qa.py` (dry run on the finished scene reproduced 225 orbits, 37 unique islands, 0 overlap, max weld 0.038 mm, 796 stacked faces, gap 9 px, scene untouched).

**18.1 Progression (same mesh, what each step bought) [Verified]**

| State | Tower + flag islands (unique) | px/m at 2048 | Coverage | Gap |
|---|---|---|---|---|
| Zero overlap, pack `ADD` 0.004 | 59 + 3 | 117.4 | 31.5% | over 14 px |
| same unfold, pack `FRACTION` 0.002 | 59 + 3 | 150.9 | 52.0% | 9 px |
| + lateral hinge bias, orientation limit 35 deg | 79 + 3 | 156.2 | 55.7% | 9 px |
| + C4 stacking of the tower (user allowed) | 37 + 3 | 254.6 | 71.3% | 9 px |
| + flag back stacked on the front (user allowed) | 37 + 2 | 258 | 70.8% | 9 px |

Density is uniform in every row (min 255.. / max 258 in the last, tower = flag), anisotropy at most 1.005, 0 flipped faces except the 48 intended ones (18.6), geometry, sharp edges and custom normals identical to the baseline (diff 0).

**18.2 Policy came late twice; ask early (user corrections)**
The brief said to avoid overlap, so I delivered zero overlap and stated it. The user then wrote that overlap was fine "because the model repeats 1/4", and later that the two flag faces may overlap. Each change raised density (156 to 254.6 to 258). Before choosing zero overlap on an asset with exact rotational or mirror repeats, compute the unique-area ratio (here 92.56 to 42.83 m2) and offer stacking with the bake caveat (rule 26). The skill's rule 17 still decides: the user's statement wins over the default.

**18.3 Weld non-planar corners, or pack_islands tears the islands [Verified]**
- Symptom: 40 hair-thin shards in the layout and a layout that looks half empty; UV-connectivity islands 125 against 59 seam islands; 66 non-seam edges whose two faces disagree on the UV of the edge ends (max 0.92 UV after the pack).
- Cause: a rigid tree unfold of slightly non-planar quads (about 0.1 mm) leaves the shared-edge UVs of neighbouring faces apart by about 1e-4 m; Blender's island detection in `pack_islands` uses an exact-ish UV match, so those edges become island borders. Five shells (4 feet and one more) fell into 13-16 pieces each.
- Fix: `weld(G, r)` averages the UV of every corner of one vertex that is joined through tree edges (largest move 0.037 mm). Result: 0 mismatching edges, 59 UV islands = 59 seam islands after the pack.
- Gate before every pack: `uv_mismatch(obj) == (0, 0)`; after the pack the UV-island count must equal the seam-island count (stack-free assets) or the representative count (stacked assets).

**18.4 Pack margin units, measured [Verified; this layout, 2048]**

| `margin_method`, margin | Gap between islands | Coverage |
|---|---|---|
| `ADD` 0.004 | over 14 px | 31.5% |
| `ADD` 0.002 | 28 px | 41.4% |
| `FRACTION` 0.004 | 17 px | 46.7% |
| `FRACTION` 0.003 | 13 px | 49.1% |
| `FRACTION` 0.002 | 9 px | 52.0% |
| `SCALED` 0.001 | 4 px | 55.5% |

`ADD` is not in final UV units when the islands were laid out at a different scale before the pack (the gap came out 3 to 7 times larger than `margin * 2048`). `FRACTION` gave gap about `2 * margin * resolution`. Use `FRACTION`, measure the gap with `raster_labels` + `min_gap`, and set the margin to the px you want (8-10 px: `FRACTION` 0.002 at 2048). Margin alone moved coverage 31.5% to 52%; do not tune packing before the margin is right. The old `SCALED` 0.001 call in section 14 gives about 4 px here (Mainport's scale may differ: measure).
`rotate=False` is honoured (verified by measuring the UVs before the pack). Rotation allowed in the pack bought only coverage 41.4% to 42.6% (`CARDINAL`) and 43.1% (`ANY`, `AXIS_ALIGNED`), so keep islands unrotated when orientation matters.

**18.5 Gravity-oriented tree unfold for tiling textures [Verified numbers, one asset]**
Why: a brick or plank tile is read by orientation. The plain tree unfold left islands tilted (edge length aligned to the axes: 38.7%); the pack was not the cause.
Method (`unfold_shell`, `orient`):
1. Root faces are steep faces first (largest area); root frame: `v` = world up projected into the face, `u = v x n`; faces with `|nz|` above 0.95 use world X.
2. Tree weight = dihedral angle + seam-hiding bias (0.05 * lowness + 0.05 * inner-ness + 0.1 for downward faces) - 0.15 for an edge between two steep faces, so the four sides of a post or deck stay in one upright row and horizontal plates attach last (top and bottom edges become the seams).
3. Refuse a hinge that would put a face of at least 0.03 m2 more than T degrees off its gravity frame (flat faces: off the axes); that face starts a new island. This is what cuts a hip roof at its four hip edges.
4. `orient`: rotate each island rigidly so the length-weighted dominant edge direction is axis-aligned (4-theta circular mean), then the 90-degree step that puts the area-weighted mean of world up toward +v; pack with `rotate=False`.
5. Cuts: look-ahead (try every tree edge on the path between the first overlapping pair, keep the cut with the fewest (overlap pairs, islands)) then up to 30 random trees. The greedy rule of section 15 (cut the largest angle on the path) cut the 8-sided flag pole into 8 single-face islands. Shells 0 (roof, 18 faces) and 2 (16 faces) went from 4 and 3 islands to 1 each. An assembly the look-ahead still shattered (pole + collar + ball, 54 faces, 8 islands) became 3 islands with 0 cuts after splitting it by height into collar, pole and ball first.

Threshold scan, tower only, before packing (share of steep-face area whose `+v` points up: dot above 0.9 / above 0):

| Variant | Islands | up > 0.9 | up > 0 |
|---|---|---|---|
| no bias, no limit | 59 | 59.1% | 78.4% |
| lateral bias, no limit | 59 | 71.6% | 90.0% |
| limit 60 deg | 68 | 78.1% | 99.4% |
| limit 45 deg | 71 | 80.6% | 99.6% |
| limit 35 deg (used) | 79 | 82.2% | 99.7% |
| limit 25 deg | 94 | 87.2% | 99.5% |
| limit 15 deg | 101 | 88.3% | 99.2% |

After C4 stacking (limit 35): 84.5% / 100%. A diagonal brace in an axis-aligned island cannot exceed dot 0.71, so the 0.9 column can never reach 100%: report both columns. This trades island count for orientation (exception to rule 19; the numbers were in the report the user approved). The island floor was 57 shells.
Seams were derived afterwards from real UV discontinuities (`seams_from_uv`), not from the tree: 683 on the tower (seam count is not a quality metric, rule 12).

**18.6 C4 stacking of exact rotational repeats [Verified geometry and overlap; bake NOT run]**
- Orbits by vertex rotation match (`c4_orbits`): 725 faces gave 225 orbits (sizes 1: 25, 2: 47, 3: 6, 4: 147); unique area 42.83 of 92.56 m2; 25 singleton faces were 22.43 m2 (self-symmetric plates, cannot stack). The 6 orbits of size 3 are small foot faces whose fourth copy has other topology (they simply stay unique). Tolerance 1e-4 and 2e-2 m gave identical orbits.
- Unfold only one face per orbit (`STATE['ORB']`, `STATE['PRE']`): a face whose orbit is already placed is skipped; then `propagate` copies UV to the mates through the corner map; seams from UV mismatch.
- Pack with `merge_overlap=True`, otherwise the copies are split off the representative. Rotation copies keep positive UV area, so there are no flips.
- Verification: `overlap_pairs_multi` 1947 pairs, `classify_pairs`: 796 exact-stack faces (700 tower + 96 flag), partial overlap 0, every exact tower pair is an orbit pair; `uv.select_overlap` flagged exactly 700 (tower) + 96 (flag), i.e. only the intended stacks. Density rose 156.2 to 254.6 px/m (predicted 1.47x from the area ratio, measured 1.63x because coverage also rose 55.7% to 71.3%).
- Pitfall: the padding test gave 1 px because island labels came from mesh connectivity (a representative face touching a mate of its neighbour looks like two islands). Label with `uv_edge_islands` on the representative faces only: 9 px.
- Pitfall: the orbit state was a module global and leaked into the flag rim unfold (KeyError). It is now `STATE` and must be reset before the next object.
- Not verified: AO/curvature/normal bake on these stacks (expected black or mixed, rule 26); mirror (D2/D4) stacking.

**18.7 Flag and other thin slabs [Verified]**
- Front (normal -Y, defined by the normal) and back are planar: `u = x - xmin`, `v = z - zmin` in meters, anisotropy 1.0, shared meters-to-UV factor with the tower so density is equal (258 / 258).
- Zero-overlap variant: back island with `u = xmax - x` (reads correctly from behind, positive area). Stacked variant (user allowed): back uses the same `(x, z)` to UV map as the front: 48 of 48 back faces have an exact front partner, all 48 have negative UV area on purpose, and the texture reads mirrored from behind (checker confirmed). Say this to the user: text or an emblem would read backwards from the other side.
- The 0.04 m rim ring (28 quads) is a developable band: unfolding gives one straight strip (5.662 x 0.04 m); forbid one cross edge at the pole side so the cut is hidden, then rotate the strip to run along u. Its width is `0.04 * density`: 6.2 px at 156 px/m, 10.3 px at 258.

**18.8 Visual checker without leaving anything behind [Verified]**
Create a numpy image (32 px squares, 256 px colour blocks to read orientation), add it as an unlinked Image Texture node (set active) to every material, set the 3D view to Solid + Flat lighting + `color_type='TEXTURE'`, overlays off, set `region_3d.view_rotation = Euler((radians(90 - elevation), 0, radians(azimuth)))`, `view_distance`, `view_location`, and take `get_screenshot_of_area_as_image(area_ui_type='VIEW_3D')` (load the tool first if it is deferred). Afterwards remove the nodes and the image, restore the active node, shading and view, and read back the node lists (identical to the start). A back view, an underside view and a top view each showed things the front view hid (diamond-looking roof was only foreshortening: confirm with the numbers, here the four eave edges were at 0 degrees in UV).

**18.9 Hand-off to the texture step [Verified up to the TextureCraft import]**
After the user approves the UV, before any texturing: collapse every object to ONE material (recipe in SKILL.md; read back slots, users, `material_index`); export a NEW FBX (`use_selection`, `object_types={'MESH'}`, forward -Z, up Y, `apply_unit_scale`, `bake_space_transform=True`, `add_leaf_bones=False`, `mesh_smooth_type='FACE'`); `texturecraft-cli new <fbx> <proj> --resolution 2048` then `bake`. Read back: 1 texture set named after the material, parts named after the objects, triangles equal Blender's (1552 = 1304 + 248), 7 baked maps, `uv.overlapRatio` 1.15 (the intended stacks). The old materials were not purged because the `*_blockout_approved` backup meshes still referenced them (users 1 each): harmless, but do not read "users 0" as the success criterion when backup meshes exist. The user then said the texturing must be delegated to the Paseo workspace "MCP TextureCraft" (an agent there got the file paths, the stack policy and the AO caveat); how that texturing turned out is NOT known. This skill ends at the hand-off.

**18.10 Mistakes of this session and their fix**

| Mistake | Cost | Fix |
|---|---|---|
| Blamed the pack for tilted islands (`rotate=False` was already honoured) | one wasted look | measure edge alignment of the UVs before the pack |
| `ADD` margin assumed to be UV units | 31.5% coverage until a gap measurement | 18.4: `FRACTION`, measure the gap |
| Packed islands torn by non-planar corners, noticed from the picture | several layouts | 18.3: `uv_mismatch` gate before the pack |
| Gap measured with mesh-connectivity labels under stacking (1 px) | false alarm | 18.6: `uv_edge_islands` on representatives |
| Zero overlap delivered although the model was C4-symmetric | density 156 instead of 254 for two rounds | 18.2: offer stacking with numbers early |
| Gravity metric thresholded at 0.9 only | braces counted as defects | report dot above 0 and above 0.9 (18.5) |
| Shared module global for orbits across objects | KeyError on the flag | `STATE` dict, reset between objects |
| `tar czf` of a symlinked skill folder (backup was 177 bytes, only the link) | none, caught by the size | `tar czhf`, then list the archive |

**18.11 Not verified**
Unity import; any bake (AO/curvature on stacked parts, normal, base colour); how the seams and the 79 islands look once the brick texture is painted; D2/D4 mirror stacking; the new scripts on scaled hierarchies, n-gon meshes or non-Z symmetry axes; texel density 258 px/m against the final brick size (texture step pending).


## 19. Level_4 ship: round window, repeated window bars, live-scene sync (2026-12-08 to 12-12; Blender 5.3 over the MCP, no bake)

**19.1 Round window disc (`wooden pirate ship 3d model.054`, 64 faces, atlas 2048)** Verified. Before: 5 islands, disc a fan with a missing wedge, radius about 46 px, 157 px/m. After: 2 islands, disc 48 faces (16 core tris, 16 step-wall quads, 16 rim quads) as one island, radius 131.9 px, 455 px/m (2.9x), ratio median 1.039 / max 1.236; wall 16 quads as one 782x65 px strip at 442 px/m, ratio 1.044 / 1.079; `select_overlap` 0, 0 flips, gaps 40+ px and 9 px. Free place: FFT correlation of the 8 px-dilated occupancy raster with a disc kernel (and later a rectangle kernel), 7599 valid centres for r=130: no island had to move. Exported FBX re-imported: 73/73 objects matched by geometry, positions 6e-8, UV identical to the edited scene.

**19.2 Window bars stacked** Verified by numbers, not by render. Body mesh with 12 identical-looking 3-face bars (3 windows x 2 sides x 2 bars) plus 4 shorter bars (rear windows): 30 + 12 faces got the UV of the first window's two bars (corner-set difference 0, 0 negative areas, only target faces changed, density 144.9-150.6 px/m). Not verified: a bake (stacked parts bake black) and the look in the viewport.

**19.3 Mistakes (all fixed, all caught by a number or by the user)**
| Mistake | Cause | Prevention |
|---|---|---|
| Parts flew away after adding a sibling copy | parent transform applied twice, stale `matrix_world` | `view_layer.update()`, copy `matrix_basis` of the sibling, compare world bbox with the region the removed faces occupied |
| 8 group empties renamed with 40 prefixes | renaming while iterating `bpy.data.objects` | iterate a `list()` snapshot; restore identity by parent chain and location from the backup blend (`libraries.load(link=True)`, then remove the library) |
| 16 original orphan meshes deleted | cleanup purged every 0-user mesh | remove only the set of datablocks created by the import |
| 4 bars missed | size filter 0.31 +/- 0.03 m | list ALL small shells (<=12 faces) with extents and ask or confirm the count with the user's picture |
| Edit made while a different .blend was open | the MCP session now pointed at another file | check `filepath`, object list and mode before editing; the /tmp work folder can disappear between days |

## 20. Level_5 ship: Mirror + No_Mirror in one atlas, curved tiling hull, filling the atlas, unstacking (2026-12-14 to 12-19; Blender 5.3 over the MCP, no bake)

Scene: 42 meshes in two groups (13 with old UV, 29 without), one material, atlas 2048, 1036-face hull body `geometry_0.004` of which the user hand-selected 367 faces as the tiling hull/deck/bottom. Policy: keep the 13 old islands' shapes, stacking allowed (later: unstack the parts the user points at), tiling islands straight and in the right direction. Every number below is from tool output; no bake, no engine import.

**20.1 Result by step [Verified]** coverage (union of triangles, 2048 raster): 32.7% (`rotate=False` pack, tiling 1.5x) -> 38.8% (pin-lock pack) -> 50.7% (tiling x2.5) -> 54.1% (scale in place) -> 63.7% (relocate small islands + scale). Tiling 191.5 px/m exactly (11 islands, 0 negative faces, 0 overlap with other meshes); everything else median 108 px/m, p5 77, p95 192, max 232 (non uniform on purpose, the user asked for it). Tiling settings: 1.5x -> 2.5x the other density gave tiling 135.8 -> 191.5 px/m and rest 90.6 -> 76.6 px/m (the pack scales everything, so raising one class lowers the other; table: 2.0x 167.7/83.8, 2.5x 191.5/76.6, 3.0x 213/71.0).

**20.2 Straight rows on a doubly curved hull [Verified numbers; one asset]** 
| Method | Result |
|---|---|
| gravity tree unfold (rule 31) | 35-42 islands, 14-19 one-face islands cut out of the visible side, fan islands tilted. The user disliked the isolated squares and said "seams all over" |
| cut into face-loop rows | 22-26 rows per patch, loops stop at tris and poles: 48 islands, worse |
| dart cuts from the border to remove overlaps | still 40 islands |
| cylinder about the ship axis / planar from the side | aniso median 1.3-1.4 and 1142 overlap pairs / 23% of faces stretched over 3x (max 22.9) at the stem |
| Follow Active Quads (after ABF, active quad = centre) | patch 1: 1 island, aniso 1.03 but still a fan; patch 2: 14 start quads gave 69-566 overlap pairs, 63-86% of faces over 1.25. Not usable on this mesh |
| ABF of the whole patch, no interior seams (on a temp copy) | 1 island per patch, aniso 1.03, 0 overlap, 0 negative faces, fan shaped, not straight |
| **contour map (used after the user said "force it straight")** | v = world z, u = least-squares scalar whose gradient matches the horizontal tangent `normalize(cross(up, n))` (weight 1 - nz^2, dense solve on the island vertices): rows exactly horizontal (v spread 0 over equal z), bow patch 128 faces aniso median 1.07 / p90 1.4 / max 1.9, stern patch 108 faces median 1.07 / p90 1.93 / max 3.3 (4 faces over 3), 0 negative, 0 overlap |
Bottom (keel) piece: connected region grown from faces near x = 0 with normal z < -0.35 and z < 1.2 m, holes filled; each bottom piece got its own ABF island and was rotated so +u follows the ship axis (median 4 deg from it). The seams between side and bottom were the user's own cuts (they selected the faces); I did not guess where the covered-by-another-mesh seams go: a ray test for "hidden under another part" found 1 to 65 faces (depending on ray length) and none on the bands the user drew, so seam placement stays the user's decision.

**20.3 Lock the tiling direction and still pack well [Verified]** Pins + `pack_islands(rotate=True, rotate_method='ANY', pin=True, pin_method='ROTATION')`: other islands rotate freely, pinned (tiling) islands keep their rotation, direction change 0 deg, rest density 83.1 -> 90.6 px/m (+9%). Fully locked `rotate=False` was the best of 5 configs without rotation (concave 83.1-83.3, convex/AABB 75.8-76, margin 0.003: 78.9); allowing rotation everywhere gave 96.5 (+16%) so locking all rotation costs about 14%. Flipping tiling islands by 180 deg (8 combinations of 2048) gave 73.5-77.1, no gain: not worth offering.

**20.4 Filling the atlas after the pack [Verified; `references/atlas_fill.py`]** The remaining white (49%) was ONE connected network of wedges around the big fixed-direction islands (largest empty region 48.8%, scattered holes 0.4%), not holes. What helped, in order: (1) group islands that overlap each other into units (stacks stay together), scale each unit about its centre by the largest factor that does not touch another unit (raster test, gap 3 px at 2048, rounds with factor cap 1.35 per round, total cap 2.5): coverage 50.7 -> 54.1%; (2) relocate the small units one by one, smallest first, into the free space with a FFT correlation of the dilated occupancy raster (position with the most occupied pixels in a 5-8 px halo, rotations 0/90/180/270 allowed, only moved when at least 5% bigger): 422 of 529 units moved, median extra scale 1.78, coverage -> 62.8%; (3) one more in-place scale pass: 106 units, 63.7%.

**20.5 Unstacking [Verified by numbers, no bake]** Stack groups the user pointed at (round knobs 88 faces, box frames 17, pyramid frames 28, rope lugs, the 15 one-face floor planks of a crow's nest, 3 hanging ropes): keep one copy, give every other copy its own free place. Not all overlaps are exact: planks and ropes were rotated or slightly different copies that still overlapped, so list overlapping islands of the same object (`overlap_pairs_multi` + `uv_edge_islands`) as well as the cross-object stacks. With the atlas at 63% the free space is fragmented: 31 of 43 islands fitted at 1.0, 12 needed 0.5x to 0.95x (the long thin ropes later needed 0.4x). The follower is scaled down, the kept copy is not: say so, the two copies then differ in density. Result: 257 overlap pairs removed, 0 involving the moved faces, 0 new. Six ropes of two ladders brought to the same density: the highest D at which all six fit was 50 px/m (55 and up failed; before 33-108 px/m).

**20.6 Mistakes (all fixed, all caught by a number or by the user)**
| Mistake | Cause | Prevention |
|---|---|---|
| `pack_islands` put the hull island on top of other meshes (6221 pairs), twice | I ran `uv.unwrap` / `follow_active_quads` in Edit Mode on the real mesh just before. Cause not proven (Observed): after switching to ABF on a temporary copy of the mesh (deleted right after) the same pack was clean | rule 36 |
| new islands 1.94x denser than the rest | I wrote them with the density factor of an earlier state, but the atlas had been re-packed (scale 0.77) since | measure the density of the current state, write with that, then equalise every island of the class and pack once (rule 39) |
| raster collision check passed, exact check found 4 overlaps | thin triangles vanish in a 512/2048 raster | exact check after every move, shrink only the offending moved unit by 7% steps (3 -> 1 -> 0 pairs) |
| "fix" sent the offending units back to their old place: 3 pairs became 48 | their old place had been taken by other moved units | never revert a unit to a place that other units may have taken; shrink in place, or revert the whole step from the restore point |
| first FFT search found no position for anything | lower bound `BM - xs.min()` was negative and a negative slice start wraps around | clip the lower bound at 0 (done in `atlas_fill.py`) |
| bottom island aligned to its neighbour's border direction (40 deg off), user said it is rotated | I minimised the angle to the neighbouring island, the user wanted the ship axis (their arrow pointed along the hull) | when two references are possible (neighbour island or world axis) say which one you use and check the user's drawn arrow numerically (median angle of grad u to the projected axis: 35 -> 4.5 deg) |
| "covered by another mesh" cut lines: isolated one-face squares in the visible side | ray test hit objects 6-20 cm away, not parts touching the hull | do not infer seams from occlusion; use the user's lines or cut where the tree unfold needs it and measure |
| first unstack placed the islands of whole objects one by one in a fixed order: 8 "NO ROOM", objects left half moved | order and no scale fallback | place biggest first, try scales 1.0 down to 0.3, restore from the backup before retrying |
| most work lived only in the unsaved live scene for days, the scene was closed later | no saved file between steps | after each approved step tell the user to save under a new name; keep restore points (`step*.npz`) and a handoff note in the project folder |

**20.7 Not verified** any bake (stacked parts left: `base.004-007`, `body.001/.002`, three islands of `co.005`); the look of the unequal densities in a render (checker removed); the 32 meshes of a later mirrored copy group; whether the last density step reached the user's later saved file in full.


## 21. Coconut Post: 200-part island, one 1024 atlas, texture app and render hand-off (2026-12-19 to 12-21; Blender 5.3 headless on copies, TextureCraft via the MCP TextureCraft workspace, no engine import)

Asset: 200 meshes, 9,944 tris (budget 10,000), 17 colour materials by Codex, collapsed to one `M_Coconut` for TextureCraft, atlas 1024. User policy: zero UV overlap, hand-painted. The open Blender on the MCP port was an old blockout, so all work ran headless on copies (restore points: `Coconut_Post_UV_v01..v05` + `_restore`). Every number below is from tool output.

**21.1 Concave n-gons [Verified]** 34 concave faces on 17 meshes (18 x 7-gon, 8 x 6-gon, 2 x 15, 2 x 52, 2 x 30, 1 x 17, 1 x 5). Fan fill from vertex 0 covered 214% of the 30-gon door-frame polygon (it hid the door), 4-12% extra on the small ones, 0% on the 52-gon sand top. TextureCraft reported 1.9% UV overlap (about 4,800 texels of 15 other parts) where my Blender exact test said 0. Fix: `concave_faces.py`, ear-clip only the 34 faces, tris 9,944 -> 9,944, UV corners unchanged, overlap 0 in the app after `file.reimportMesh` (layers and parts kept, 0 orphan masks). Cost of finding it late: one extra rebake and a re-cook of every UV-bound image.

**21.2 Layout results [Verified]** (islands / coverage / big-part px/m / min gap): v01 xatlas-weighted charts 779 / 59.9% / 37-38 / 4.09 px; v03 tree unfold per object 483 / 54.4% / 31.8 / 3.45 px (114 of 200 objects accepted, island count after save 483 while the in-run count said 351: not explained); v04 = v02 charts + FFT relocation (GR 5) 779 / 64.0% / 38 / 4.09 px (scale cap 2.5 on small islands: p95 295, max 601 px/m: small islands got far denser than needed). Solidity-gated unfolds: 662 islands 58.7%, 486 islands 51.6% (fewer islands = lower coverage). Wall clock: relocation 5-9 minutes on CPU.

**21.3 Rope strips [Verified]** `Mooring wrap` x4 = 40 quads (4 x 10 cells) + 2 ten-gon caps; old density 27-40 px/m, 4 px wide rows (cannot hold a twist stripe). Strip UV via `rope_strip_uv.py` (`mode='grid'`) gave one 1.62 x 0.24 m strip per ring. Insertion into the free area failed above 80 px/m even split into 2/4/5 pieces; full repack with the strips weighted 4x -> 147.5 px/m, strip 238 x 36 px, aniso 1.41, 0 flips, 0 overlap, atlas coverage 64.4%, min gap 2.71 px (two pairs < 4 px, left). TextureCraft then painted a twist that read as rope in the closeup.

**21.4 Camera from the concept [Verified]** 9 landmarks (seal, porthole, door knob, mailbox, two ridge caps, two bollards, palm crown): az 32.7, el 20.8, distance 23.64, focal 3070 px = 88 mm (36 mm sensor), shift x 0.059, y 0.028, rms 12.8 px (1254 px image); leave-one-out az 31-33, el 20-22. Render: Cycles 64 samples + denoise, three weak sun lights, film transparent, composite on the concept background (254,239,221) with a purple blurred contact shadow.

**21.5 Style measurement and grade [Verified]** model-pixel statistics (concept / render before / render after a global grade): saturation 0.648 / 0.584 / 0.648, luminance p5 0.301 / 0.259 / 0.301, p50 0.622 / 0.636 / 0.621, p95 0.869 / 0.912 / 0.869. The full-strength grade matched the numbers but over-saturated wood and sand on the angled view (judged by eye on the front-left render); half strength (gain 1.069) gave 0.614 / 0.280 / 0.629 / 0.890. Hue shares: yellow 8.4 / 9.1 / 9.1%, blue-violet 4.4 / 2.3 / 2.3%.

**21.6 Mistakes (all found by a number, an image or the user)**
| Mistake | Cause | Prevention |
|---|---|---|
| Overlap reported 0 while the app said 1.9% | different triangulation of concave n-gons | rule 43 |
| Renders v01-v06 without the mailbox | script deleted Empties (parents) | rule 48 |
| Camera "not like the concept" | eyeballed az/lens | rule 47 |
| Colour claims from hand-picked boxes | boxes on different parts | rule 49 |
| Review images in /tmp invisible to the user | agent saved there | rule 50 |
| Reported "(path only) images" without attaching | I linked paths in text | embed the image in the message |

**21.7 Not verified** Unity import, double-sided leaf material in game, bake in an engine, min gap 2.71 px effect on mip levels, whether `concave_faces.py` as a module reproduces the session counts (the same code ran as scripts).
