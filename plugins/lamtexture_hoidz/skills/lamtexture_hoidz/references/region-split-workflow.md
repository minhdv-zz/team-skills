# Region split: one mesh, many materials -> parts -> geometry masks

Problem: a texture set's whole mesh is one part (e.g. `Tower.001` with brick, stone, wood, roof, gold, lamps in one object). TextureCraft can mask by part name only, and generators cannot segment materials. Solution used and verified on a two-tower gate (7356-face tower, 399 loose islands): classify the mesh's loose islands in Blender, split into objects per class, export an FBX, reimport.

Do not change vertex positions, UV or materials. The user's `.blend` stays unsaved.

## 1. Look at the asset (Blender, via MCP `execute_blender_code`)
- `get_objects_summary`, then per object: faces, verts, material slots, number of loose islands, world dimensions, parent, modifiers. Hand-modelled props often have one island per stone, plank, rivet or link (hundreds). If a mesh is one big island this workflow does not apply.
- Find the up axis and the world extents before classifying. In this FBX import the world was Z-up, towers at y=+/-23.2, ground z=-10.4 .. top z=41.1. TextureCraft shows Y-up: TC y = Blender z. A TC camera `target` equal to the Blender bbox centre confirms the unit scale (here scale 1).
- Dump island stats with `scripts/blender_island_dump.py` (writes JSON: per island face indices, count, world bbox, area-weighted normal, UV centre). Use `matrix_world` so positions are world space.

## 2. Classify (print tables, do not guess)
Group islands by `(face count, bbox size)` and print a table per tower side (see `scripts/blender_island_dump.py --summary`). Typical signatures from the gate tower:
- Corner stone blocks: many islands with the same face count (25) and size (3x4x3).
- Base stones: z below the wall zone.
- Brick wall: a 4-face box island with a large size (it is a panel, 4 side faces).
- Banner cloth: one island with a thin dimension (0.3) and a large face (4.7 x 7.9).
- Wood: beams and posts between wall top and roof; window arch frame.
- Window glass: flat islands (one dimension ~0) inside the cabin zone.
- Roof: islands in the roof height band. Gold: finial/ball/pole above it; rods and caps.
- Chain: repeated small islands (24 faces) between the towers at link height; lantern: islands on the outer face, glowing core = small box (8 faces, ~2.9 wide).
- Gate: one big plank panel (39 faces), straps, braces, many 1-sized rivet islands.
Rules combine height band, island size, face count and lateral position. Expect some manual exceptions (e.g. rods vs banner of equal height). Put the rules in a function `classify(island)`.

## 3. Preview in the viewport
Make a debug copy of the mesh with one temporary material per class, flat shading, material colour, look from RIGHT and FRONT (`view3d.view_axis`, `view_selected`). Fix the rules until the picture reads like the concept. Pitfall: a mesh copy keeps its original material slot at index 0; clear `mesh.materials` before appending the debug materials or every colour is shifted by one.
Remove the debug objects and materials afterwards.

## 4. Build the split objects and export
`scripts/blender_split_export.py`: for each class, copy the source mesh, `transform(matrix_world)`, delete faces not in the class (bmesh), remove loose vertices, create an object named `<Prefix>_<Class>` with the original material slot and UV intact. Children of a parent (flags, gate doors) are baked to world space too. Check `sum(faces) == source faces`.
Export: `export_scene.fbx(use_selection=True, object_types={'MESH'}, axis_forward='-Z', axis_up='Y', global_scale=1.0, apply_unit_scale=True, add_leaf_bones=False)` to a NEW file (`.../Out/Name_split.fbx`). Vertices are in world space and objects have identity transforms. Part names to use later: the object names.
Delete the temporary collection/objects from the Blender scene.

## 5. Reimport (headless, on a copy)
```
texturecraft-cli run Orig.tcraft file.reimportMesh '{"path":"/abs/Name_split.fbx"}' -o Name_split.tcraft
texturecraft-cli info Name_split.tcraft
```
Check in `info`: `triangles` unchanged (16242 stayed 16242), `textureSets[].baked.maps` still listed, `textureSets[].parts` lists the new object names, materials in the same order (`M_Tower.001`, `M_Gate.002`). Vertex count may differ by a few (shared vertices); that is fine. UV warnings (overlap, zero-area triangles) are unchanged from the source: report, do not fix.
Open the result in the app by relaunching it with the file (bridge cannot open it).

## 6. Colour with geometry masks
`scripts/make_color_batch.py` turns a spec into a batch: per set, per region a fill with `geometryMask`, only baseColor enabled, inserted above the user's base layer. Render (`texturecraft-cli render`) and compare with the concept. Then add the shading layers (`stylized-recipe.md`).

## Limits
- Classification is a heuristic per asset; a few islands may land in the wrong class. Show the user the picture and fix by listing the faulty islands (centre, size).
- Islands with textured detail inside one island (anchors, brick pattern) cannot be coloured separately: that detail needs painting or decals (UNVERIFIED).
- A mesh whose islands are large merged shells needs polygon selection by normal/height instead; not tried here.
- UV overlap (357% on this asset) means stacked islands share texels. Confirmed in use: the two towers, banners, flags and many stones share UV; a layer painted for one shows on all copies (emblems appear on both towers, which is wanted; per-stone or position-based effects are not). The user chose overlap deliberately.
- Refinement of an existing split by connected components and the reimport checks: SKILL.md 4.3.1/4.3.2.
