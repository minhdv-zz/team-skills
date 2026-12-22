---
name: blender-uv-texturing
description: UV unwrap, atlas-map, project textures, use alpha decals, bake maps/lightmaps, and prepare texture-driven Blender assets for glTF/GLB export. Use whenever the user provides texture packs, texture atlases, decals, UV layouts, lightmaps, wants a texture to fit a mesh 1:1, or reports stretched/off textures. Also covers UV production: seam placement, unwrap method choice, overlap/flip/density QA, packing several objects into one atlas, repairing existing UVs locally, strip UVs for ropes/tubes/coils (u along the tube), packing new islands into the free area of an existing layout, cutting a scene down to few islands (spanning-tree unfold), unstacking identical parts so AO/curvature bakes stop going black, per-object density boosts (flags, hero faces), splitting materials to match a concept (chia vật liệu theo concept), collapsing a scene to one material, gravity-oriented islands for tiling brick/plank textures, stacking exact rotational repeats (C4) and flag front/back, pack margin/gap calibration, welding non-planar corners before packing, and the hand-off to the texture step. Pairs with reference-to-3d for template-accurate reconstruction and blender-materials for PBR values.
allowed-tools: Read Bash Glob Grep mcp__blender__execute_blender_code mcp__blender__get_scene_info mcp__blender__get_object_info mcp__blender__get_objects_summary mcp__blender__get_object_detail_summary mcp__blender__render_viewport_to_path mcp__blender__search_api_docs mcp__blender_official__execute_blender_code mcp__blender_official__get_objects_summary mcp__blender_official__get_object_detail_summary mcp__blender_official__render_viewport_to_path mcp__blender_official__search_api_docs
author: "Snow"
---


## MCP backend

Use when: Texture atlas/UV/baking/lightmap/decal work in Blender; any request involving texture fit, UV islands, project-from-view, texture packs, alpha decals, or baked maps.

If [../text-to-blender/references/mcp-backends.md](../text-to-blender/references/mcp-backends.md) exists, read it before the first Blender call; if it does not, use the Blender MCP tools available in the session. Prefer official MCP for shared capabilities; preserve the selected backend for the whole task. Tool names in recipes are client/legacy examples: map them through that reference (when present) and the agent-host guide.
# Blender UV Texturing

This skill fills the gap between “assign a material” and “the supplied texture pack actually fits the model.” It is mandatory for template/atlas-driven assets.

## Decision tree

```
What does the texture represent?
├── Whole object from front/reference → Project-from-View style UVs from the validation camera
├── Atlas with separate parts         → crop/map each part to its own UV island/rectangle
├── Repeating material                → generated/object coords or tiled UVs
├── Face/expression decal             → alpha material plane or projected UV island; no black background
├── Roughness/bump/normal map         → Non-Color data, correct node type
└── Lightmap                          → separate UV/lightmap channel or optional multiply helper; not emission
```

## Non-negotiable rules

1. Image textures need a material node setup to render/export; viewport UV display alone is not enough.
2. Basecolor/albedo = sRGB. Roughness, metallic, bump, normal, AO/lightmap = Non-Color.
3. Atlas textures must be mapped by region. Never apply a full atlas to every mesh part.
4. Alpha decals must use alpha-connected material settings (`BLEND`, `Alpha Hashed`, or `Alpha Clip`) and a keyed/correct PNG. Do not leave black planes.
5. For GLB, keep to exporter-recognized nodes where possible: Principled BSDF with Image Texture inputs, UVs, normals, tangents.
6. Validate with a checker texture or overlay render before final material tuning.
7. Cut seams at material boundaries when the mesh has more than one material/colour group or the user asks for the split (observed user requirement). Every edge between faces of different `material_index` is a seam; no UV island may mix materials (verify `islands_mixing_materials == 0`). Keep the cuts if the materials are later merged, unless the user says otherwise.
8. Never report UV as overlap-free from a self-written check alone. Run `bpy.ops.uv.select_overlap()` and an exact triangle-pair test; overlap inside one island is not caught by flipped-face counts or island-vs-island checks. Classify overlap: exact stacks (identical/mirrored islands sharing texels) are intentional and reported separately; only partial overlap is a defect (reference section 4).
9. When UVs already exist and the user reports a local defect, fix only the defective islands. Do not clear seams, re-unwrap or repack everything without a technical reason and without saying so first. On a mesh the user has edited, back up and diff the UVs before any overwrite and never flatten their stacks or density boosts (reference section 2). Exception: if nearly every face has about zero UV area (colour-palette lookup UVs, not a layout) there is nothing to preserve: unwrap fully, keep the original UVs on the source mesh, and say so.

10. **Geometry gate before UV (Gate vs Gate.001, 2026-11):** do not unwrap, repack or tune density until the mesh passes the health check in `blender-modeling` rule 12 (0 inverted parts, 0 inconsistent-winding edges, no near-duplicate parts by bbox IoU) and has no zero-area or degenerate faces. One twisted ribbon face (aspect ~1:220) collapsed a whole pack to scale ~1e-42; the fix was deleting it, not tuning the pack. A long density pass on a mesh the user then rebuilt was wasted.
11. **Budget by unique 3D area:** before packing, sum 3D area of unique faces (stack copies excluded). Stack mirrored/identical sides first, then pack. Numbers and cause analysis: reference section 12.
12. **Seams are metadata, shading is separate:** cut only what the unwrap needs; seam count is not a quality metric (user's final mesh had 0 seams). Do not change shading in a UV step.
13. **No optimality claim without measurement (rule from the user's UV-optimization prompts; the transcript holds no incident of such a complaint):** record the baseline (coverage, density min/median/max, padding, island count), run the alternatives, compare, report actual deltas. If UV coordinates are unchanged after a run, state it and explain why (measured benefit ~0, risk higher, rolled back). A measured "no change" is a valid result; "already optimal" without numbers is not. A script that ran is not proof of an optimisation.
14. **Mirror UV orientation is not an error:** red/negative-area UV on stacked mirror copies is intentional. Tell it apart from wrong 3D normals by per-part signed volume and winding-edge check on the mesh, not by UV colour. Do not "fix" one with the other.
15. **Texture-preservation check before moving islands:** if nearly every face has ~0 UV area (palette lookup) or the mesh uses a fixed atlas/hand-painted texture, moving islands changes the appearance. Detect this first (sample colour per face before and after, compare); for lookup UVs follow rule 9's exception.
16. **Straighten only with evidence:** diagonal or irregular islands are not defects by themselves. Straighten only if it lowers distortion without raising anisotropy or breaking seams (reference section 13).
17. **Project policy beats skill defaults (Mainport vs tower, 2026-11):** a rule the user states for a project or scene (for example "no overlap in this scene, I do not control the repeated modules", or "stack the mirrored sides") overrides this skill's stacking default. At the start of UV work, state which policy applies (stack allowed or zero overlap); if memory and the request disagree, ask. Under zero overlap: `merge_overlap=False`, unique UV per face, no deliberate stacks. Stacking is only safe where the user controls the repeated modules.
18. **Hero-face assertions (Mainport sail, 2026-11):** turn every user priority about size ("front bigger, back may be small", "wall and flag largest for tiling") into a numeric check, for example `density(front) >= k * median`. Define which side is "front" by its normal vector and tell the user. Re-run the check after every unwrap, unfold, split, flip and pack. In Mainport the sail's back face stayed larger than the front after several passes until the user noticed; the cause was not traced (the "front = -Y" choice was an inference).
19. **Fewest islands is a default goal, not an extra (Texture_grp, 2026-11-18):** the user has asked for fewer, less fragmented islands more than once and corrected the omission. Never ship a blanket hard-edge seam pass (40° gave 1416 islands for a floor of 217). Record the island count and the shell floor (connected shells) before and after, and report both. Method: per object, isometric spanning-tree unfold, one island per shell, cutting only where a dry run overlaps; accept an object's new layout only if overlap = 0, no new flips and distortion not worse, else keep its old layout (reference section 15). Only the user's own hand-made UVs are exempt (rule 9). Exception: a tiling brick/plank texture may need extra cuts for island orientation; report both numbers (rule 31).
20. **"Intensity" / "độ nét" means texel density:** equalise it across all objects, then apply any per-object boost the user names (for example flags 8x) and confirm the achieved px/m per boosted object. A boosted object to be painted should be a single island.
21. **Rope/tube/coil parts get strip UVs, not Blender's unwrap (Miniport rope, 2026-11-19):** u runs along the tube, v around it, one rectangle per rope, one straight seam. Quad tubes and hoops: integer grid lift with a two-phase BFS; straight tubes with ragged end clusters: cylindrical projection for the long faces; caps, knots and clamps: face-unit tree unfold as separate islands. Orient so every face has positive UV area (then a diagonal stripe turns the same way on every rope). Code: `references/rope_strip_uv.py`, method and numbers: reference section 16.
22. **Scoped re-UV inside an existing atlas (Miniport rope, 2026-11-19):** touch only the target faces. Free area = raster of every other UV triangle (4096) dilated by the gap. Free area is not usable area: 58% was free, yet long strips (about 220-240 px x 33 px) stopped fitting above 20 px/unit because channels were too narrow. Report area needed vs free and the highest density that fits; never shrink below the density the user asked for; rotate 90 degrees only (keep u along the tube) unless the user allows more. Verify afterwards that every loop outside the scope equals the backup (0 differences).
23. **A rectangle cannot be isometric for a bent tube:** per-face density spread was 0.89-1.28 of nominal on coils (median 1.01). Nominal = target gives median = target but about half the faces below it. To guarantee every face at least the target, nominal must be target/0.89 (measured need 22.5 for 20). Report per-face min / p5 / median / max and % of faces at or above the target, not only the median, and say which definition you used.
24. **Both overlap tools, again (Miniport rope, 2026-11-19):** my exact triangle test (eps 2e-5) found 0 overlaps while `uv.select_overlap` flagged 22 rope faces. Cause: non-planar quads projected to 2D made the shared vertex of two neighbours differ by about 0.04 px, so edge-adjacent faces overlapped by a sliver. Fix: snap all corners of one 3D vertex that lie within 0.03 world unit to their mean (`snap_corners`), then 0 flagged. Run `select_overlap` over ALL meshes (objects not in scope may already overlap: count only the faces you changed).
25. **"Component" means edge-connected faces:** vertex-connected search merged parts that only touch at a vertex (a rope sharing vertices with its pole came out as one 269-face component). Identify the user's components by edge connectivity and confirm with the face counts they gave.
26. **Stacked identical parts break AO/curvature bakes (Texture_grp planks, 2026-11-19):** the user reported black AO on deck planks; the cause found was 12 identical plank objects sharing one UV rectangle (max UV diff 0) plus one object with 7 shells stacked on each other. When a bake complaint names parts, give each named part its own island (translate each object's UV to its own shelf slot BEFORE `pack_islands(merge_overlap=True)`, otherwise the pack glues them back together), leave other deliberate stacks alone and list them in the report as "still stacked, will bake black if they matter". The fix was verified by overlap tests only: no bake was run, so never say the AO is fixed (reference section 17.1).
27. **Identify objects before deciding "keep" or "redo" (Texture_grp, 2026-11-18):** a coarse screen (outside the default tile, density 98-272 px/m, no zero/negative faces, CV below 0.2) found the user's 16 hand-made objects, and a backup diff proved they were untouched (max diff 0). The same screen also called three old-layout objects "good": two were 1-face window/roof panes and one (`polySurface280`) was the torn flag whose concave 6-gon overlapped after the repack. Identify by viewport selection plus screenshot, or by the nearest object centre to a pixel (reference 15), before keeping, boosting or unstacking anything. Take every count you report from the data (`len(list)`), not from memory: 17 was said, 16 was real.
28. **Weld non-planar corners before packing and compare UV islands with seam islands (Watchtower, 2026-11-20):** a rigid tree unfold of slightly non-planar quads leaves shared-edge UVs about 1e-4 m apart and `pack_islands` then tears the islands: 66 mismatching edges, 125 UV islands against 59 seam islands, about 40 thin shards, a half-empty layout. Average the UV of all corners of one vertex that are tree-connected inside an island (`weld`, largest move 0.037 mm). Gate: `uv_mismatch == (0, 0)` before the pack, and after the pack UV-island count = seam-island count (or the representative count when stacked). Reference 18.3.
29. **Pack margin is not the number you type (Watchtower):** on the same layout `margin_method='ADD'` 0.002 gave a 28 px gap and 41% coverage, `FRACTION` 0.002 gave 9 px and 52%, `SCALED` 0.001 gave 4 px and 55%. Use `FRACTION` (gap about `2 * margin * resolution`), measure the gap on a raster, and set it to the px you want (8-10 px). Do not tune packing, rotation or density before the margin is right. Reference 18.4.
30. **Exact rotational (or mirror) repeats: offer stacking early, with numbers (Watchtower, user corrections 2026-11-20):** the user allowed overlap "because the model repeats 1/4" after I had delivered zero overlap, and later allowed the two flag faces to overlap; density went 156 to 254.6 to 258 px/m. Before settling on zero overlap, compute the unique-area ratio (here 92.56 to 42.83 m2) and offer stacking with the rule 26 bake caveat. Method (C4 about Z; `orbit_stack_uv.py`): face orbits by vertex rotation match, unfold one face per orbit, copy UV to the mates through the corner map, `pack_islands(merge_overlap=True)`, then check partial overlap = 0, every exact pair is an orbit pair, and the padding on representative faces only (island labels by `uv_edge_islands`; mesh-connectivity labels gave a false 1 px). Rotation copies keep positive UV area; a flag back stacked on the front is negative on purpose and reads mirrored from behind: say so. Reference 18.6-18.7.
31. **Tiling brick/plank texture: orient islands by gravity and report the island cost (Watchtower):** a tile is read by orientation, and the plain tree unfold left islands tilted (38.7% of edge length axis-aligned; the pack was not the cause, `rotate=False` is honoured). Root faces steep-first with `v` = world up in the face, bias the tree to join steep faces to each other (-0.15), refuse a hinge that turns a face of at least 0.03 m2 more than 35 degrees off its gravity frame (cuts a hip roof at its hip edges), rotate each island so edges are axis-aligned and mean up points to +v, pack with `rotate=False` (rotation gains only 1.2-1.7 points of coverage). Measured: steep-face area with `+v` up (dot above 0.9 / above 0) 59% / 78% (plain) to 82% / 99.7% (limit 35, 79 islands against a floor of 57; limit 25 gave 94 islands). Report both columns: an axis-aligned 45-degree brace cannot pass 0.71. This is the stated exception to rule 19 (island count up, orientation right); give both numbers. Reference 18.5.
32. **Hand-off to the texture step (user rule, 2026-11-20):** once the user approves the UV and says to go on, first collapse every object to ONE material (recipe below; the user reminded me when I started without it), export a NEW FBX, create and bake the TextureCraft project (`texturecraft-cli new`, `bake`), check triangles, parts and baked maps against Blender, then delegate the texturing to the Paseo workspace "MCP TextureCraft" with a brief that states the stack policy and the AO caveat (the user: "you must call the workspace MCP TextureCraft"). Do not texture in the UV session. Settings and the verified read-back: reference 18.9.
33. **Round window / disc part: one polar disc, straight strip for the wall (Level_4 `.054`, 2026-12-08):** unwrap the face disc as ONE island by polar development about the axis (vertex = (rho cos th, rho sin th), centre vertex pinned, no radial seam); a small step wall between core and rim is developed radially into the disc (cylinder step cannot flatten, ratio about 1.08-1.2 on those faces) instead of cutting a ring seam. Refine with Blender `ANGLE_BASED` on the island, then similarity-fit back to the polar layout (median 1.039, max 1.24, 0% area above 1.3; `MINIMUM_STRETCH` and a home-made edge-length relaxation were worse). The side wall is a cylinder development: u = angle x mean radius, v = mean slant, one straight cut at the lowest rung. Free space came from a FFT test of the 8 px-dilated occupancy raster (nothing had to move). Reference 19.1.
34. **Match repeated parts by geometry, never by name or position order (Level_4 windows, 2026-12):** the same window bar appears several times (3-face open shells, +/-x mirrored, different lengths). Pair parts by local frame (long axis sign by dominant axis, outward normal, up-projected W) and faces by local centre; per face choose the cyclic corner shift of the source UV loop with minimum 3D error so every copy keeps positive area. A mirrored copy cannot be rotated onto its source: accept the width-flip (rectangle covers the same texels). Filter bars with a size window wide enough: a 0.31 m filter missed four 0.237 m bars and the user had to point them out. Reference 19.2.
35. **Do not trust `matrix_world` right after reparenting, and never rename a collection while iterating it (Level_4, 2026-12-08):** a new object parented with `matrix_parent_inverse` copied from a sibling kept its old basis, so the parent transform was applied twice (parts flew 4 m away) while `matrix_world` still read stale values; call `view_layer.update()`, compare to the sibling, and when siblings share parent+inverse, copy `matrix_basis`. `for o in bpy.data.objects: o.name='_orig_'+o.name` re-sorts the collection and re-prefixes objects up to the 255-char limit: iterate over `list(...)`. Cleanup must remove only datablocks the import created: purging all 0-user meshes also deleted 16 original orphans. Reference 19.3.
36. **Never run Edit-Mode UV operators on the real mesh right before a pack (Level_5, 2026-12) [Observed]:** after `uv.unwrap` / `uv.follow_active_quads` in Edit Mode on the tiling mesh, two later `pack_islands` calls put its islands on top of other meshes (up to 6221 overlap pairs); the same pack was clean every time when the unwrap ran on a temporary copy of the mesh (copy object + mesh, unwrap there, `foreach_get` the UV, delete both) and the result was written back with `foreach_set` in Object Mode. The cause was not proven, the workaround was verified. After EVERY pack run the exact overlap test (rule 8) across all objects and compare with the pair set before the step. Reference 20.6.
37. **Lock the tiling direction but keep the pack efficient (Level_5) [Verified]:** pin the loops of the tiling islands (bmesh `pin_uv`, Edit Mode) and pack with `rotate=True, rotate_method='ANY', pin=True, pin_method='ROTATION'`, then clear the pins. Measured: tiling direction change 0 deg, other islands +9% density; all-locked `rotate=False` loses about 14% against free rotation; 180-degree flips of the tiling islands gave nothing. Reference 20.3.
38. **A raster collision test is not an overlap test (Level_5) [Verified]:** moving, scaling or relocating islands with a raster/FFT check left 4 overlaps (thin triangles vanish in the raster). Every such step ends with the exact test; fix only the unit you moved, by shrinking it in 7% steps (3 -> 1 -> 0 pairs). Do NOT send it back to its old position: that place may already belong to another moved unit (3 pairs became 48). Group islands that overlap each other into one unit and transform the unit with one factor about one centre so stacks stay stacks. `references/atlas_fill.py` has the FFT placement, `pair_set` and `new_cross_pairs`. Reference 20.4.
39. **Write new islands with the density of the CURRENT state (Level_5) [Verified]:** new tiling islands were written with a factor from an earlier state and came out 1.94x denser than planned because the atlas had been re-packed in between. Measure the density of the current atlas, write with it, then bring every island of the class to one density and pack once. Report the p5/median/p95 of each class, not only the median.
40. **Straight rows on a curved shell: contour map, and say what it costs (Level_5) [Verified, one asset]:** isometric unfold, face-loop strips, cylinder, planar and Follow Active Quads all failed on the doubly curved hull (reference 20.2 table). What the user accepted for "force it straight": v = world z, u = least-squares scalar whose gradient follows `normalize(cross(up, n))` (aniso median 1.07, p90 1.4 to 1.9, max 3.3, rows exactly horizontal). Offer it with those numbers; keep the isometric island when the user does not ask for straight. Do not infer seams from "hidden under another part": a ray test found nothing on the bands the user had drawn. Ask or take the user's lines.
41. **Fill the free atlas by scale-in-place, then relocation, and name the trade (Level_5) [Verified]:** the white space left by large fixed-direction islands is one connected network of wedges, so small holes cannot be filled by scaling alone. Order: scale each unit about its centre as far as it fits (cap 2.5x), then relocate the small units smallest first with FFT placement (rotations 0-270 only for parts with no texture direction), then scale again: coverage 50.7 -> 63.7%, rest median 83 -> 108 px/m. This makes density non-uniform: get the user's OK first and report the spread. Unstacking in a full atlas: biggest island first, scale only the follower down as far as needed (0.4x-0.95x in Level_5) and tell the user the copies now differ in density; ropes meant to match were brought to one density, the highest that fits (50 px/m). Reference 20.4-20.5.
42. **Which direction, which part: confirm the reference (Level_5 user corrections):** a bottom panel aligned to its neighbouring island instead of the ship axis was "rotated" for the user; measure against the reference the user draws (arrow = axis), say which reference you used, and when they say "this island / this face" read their live selection (reference 6). Keep a restore point per step AND ask the user to save the `.blend` under a new name after each approved step: the unsaved scene was closed and only a later saved copy still held the work.

43. **Concave n-gons break the texture app, not Blender (Coconut Post, 2026-12) [Verified]:** the TextureCraft agent diagnosed a fan from vertex 0 that fills the notch (my own fan drawing of the same polygons reproduced the covered area, the app code was not read); Blender ear-clips. My exact overlap test said 0, the app reported 1.9% overlap and a 30-gon horseshoe door frame (`Timber jamb`) became a solid plate over the door (fan area 214% of the polygon). 34 concave faces on 17 of 200 meshes. Before the texture hand-off run `references/concave_faces.py` (`concave_report`), triangulate ONLY those faces (ear clip, tris unchanged, UV corners unchanged), export a NEW file, and run the overlap test with the CONSUMER's triangulation (fan) as well as Blender's. Reference 21.1.
44. **xatlas placement mirrors charts; pack with Blender instead (Coconut Post) [Verified]:** `xatlas.add_uv_mesh` returned some charts reflected (det -1 in the fit back to the original chart), so placement by xatlas cannot be written back without flipping faces. Write chart scales (priority weights) first, then `pack_islands(rotate=True, rotate_method='ANY', margin_method='FRACTION', margin=0.002, shape_method='CONCAVE')`, then fill free space with FFT relocation (`atlas_fill.py`, rotations 0-3 only for parts without texture direction). Numbers: reference 21.2.
45. **Fewer islands costs density, say both (Coconut Post) [Verified]:** tree unfold per object (rule 19) took 779 -> 483 islands (floor 204) but large parts fell 37.5 -> 31.8 px/m and coverage 59.1 -> 54.4%; the user asked for "the arrangement of v03 with the structure of v02": keep the rectangular charts and run only the FFT relocation (coverage 64.0%, big parts unchanged). Offer both with the table, then do what the user picks. Reference 21.2.
46. **A long thin strip does not fit into an existing atlas; repack with weight (Coconut Post) [Verified]:** 4 rope rings (40 quads, strip 4 x 10 cells) could not be inserted into the free area of v02 or v04 at more than 80 px/m (free space was fragmented, FFT/ring-cut variants all failed at 100+). Repacking the whole atlas with the strip charts weighted 4x gave 147.5 px/m (before 27-40) and 0 overlap; side effect measured: minimum gap fell 4.09 -> 2.71 px (two pairs below 4 px, not fixed). Reference 21.3.
47. **Match the render camera to the concept by solving it (Coconut Post) [Verified]:** an eyeballed 38 deg / 42 mm camera "did not look like the concept" (user). Fit az, el, distance, focal length and principal point to >= 9 landmark correspondences (`references/camera_fit.py`): az 32.7, el 20.8, 88 mm, rms 12.8 px of 1254; leave-one-out kept az 31-33. A long lens (88 mm) was the main correction. Reference 21.4.
48. **Never delete Empties in a render script (Coconut Post) [Verified]:** render scripts v01-v06 removed non-mesh objects, so every child of an Empty lost the parent transform and the mailbox vanished from all renders I sent; I noticed only when comparing with the concept. Hide Empties (`hide_render`, `hide_viewport`) instead, and compare every render with the concept for missing parts, not only for colour.
49. **Measure style on masked model pixels, not hand-picked boxes (Coconut Post) [Verified]:** boxes picked by eye on two images landed on different parts (a "wall" box fell on wood). Use all model pixels (mask = differs from the background) and report mean HSV saturation, luminance p5/p50/p95 and hue shares for concept and render. Post-grading to make the totals match is possible (`composite2/3`) but one global gain over-saturates the already-saturated wood: apply half strength and look at every angle. Reference 21.5.
50. **Hand-off with existing material data (Coconut Post, user instruction) [Verified]:** when the scene already carries a material split (colours) from another agent, export a ONE-material FBX for TextureCraft and keep the multi-material `.blend` plus `materials.json` (`by_material` = part names) so the masks are built from that data; delegate the texturing to the Paseo workspace "MCP TextureCraft" (rule 32) and ask it to copy review images into the project folder and embed them as markdown (images left in /tmp were invisible to the user).
51. **Split materials per face from enlarged concept crops (Level 3 ship, user corrections 2026-12-22):** before assigning materials to match a concept, read [references/material-split.md](references/material-split.md). Crop the concept 5x or more per part, group by substance as well as colour (rope and gold trim are two materials), and split inside an object at corner posts, window panes and the waterline. Do not use "faces up = deck", "largest face = glass" or pixels in shadow as rules. Check each part beside its concept crop before saying there are no errors: matching face counts prove nothing about colour.

## UV production workflow

0. Geometry gate (rule 10) and unique-area budget (rule 11) first.

Details and code: [references/uv-production.md](references/uv-production.md). Read it for any seam, unwrap, packing or overlap task.

1. Inspect first, read-only: mode, active object, UV layers, face/vertex counts, zero-area UV faces (palette-lookup UVs), materials, custom normals, hidden objects. The user may be editing the scene live.
2. Ask only for decisions the user owns (material grouping, resolution). Ask when a term is ambiguous (for example "unlock normals").
3. Seams: material boundaries first. Then minimise islands (rule 19; for a tiling brick/plank texture use the gravity-oriented unfold of rule 31 and give both island numbers): try the spanning-tree unfold per object before any hard-edge seam pass; use hard edges (about 40° for bevelled hard-surface) only as the fallback for objects whose unfold overlaps; cut every closed ring/tube once.
4. Unwrap with ANGLE_BASED. A folded island, or one with density CV above about 0.2: re-unwrap just that island with MINIMUM_STRETCH (select overlap + flipped faces, grow with `select_linked(delimit={'SEAM'})`); if it still overlaps or stays stretched, split it with a BFS cut and unwrap again. For tubes, poles and bulbs with heavy stretch, use the isometric unfold plus recursive bisect (reference section 14); do not use ABF/LSCM there without a per-face density-spread check, because they pass an anisotropy test while crushing density. Extra cuts raise the island count: say so before applying, since the user also complains about fragmented UVs. Unwrapping a selection changes that island's scale: always repack afterwards. Ropes, tubes and coils skip this step: use rule 21.
5. Equalise density (`average_islands_scale`, or one shared meters-to-UV factor when you write the UVs yourself) and pack all objects in one call (gap 8-10 px at the target resolution: set it with `FRACTION` and measure it, rule 29). Weld first and gate on rule 28.
6. Priorities: uniform density is a baseline, not the goal. Ask (or propose) which hero areas, or areas that will get tiling/alpha textures, should be scaled up (reference section 3).
7. Only on request or a many-islands complaint: compute the floor (same-material connected shells) and merge small islands with strict acceptance; identical/mirrored islands may be stacked only on request or with the bake warning (reference section 11), and never under a zero-overlap project policy (rule 17). If the asset has exact rotational or mirror repeats, state the unique-area ratio and offer stacking at the plan stage (rule 30).
8. Run the checklist below, view the layout and a checker render (not numbers alone), then report what was measured and what was not verified (for example: no bake yet, areas not seen). When the user approves and moves on to texturing, do rule 32.

### Optimisation protocol (rules 13 and 18)

Inspect, Measure, Plan, Backup, Execute, Compare, Validate, Report. Do not skip a step and do not report from the plan.

1. **Inspect and Measure (read-only):** baseline table with coverage, island count, density min/median/max, % area with anisotropy above 1.25 and 1.5, per-face density spread, negative-area faces, overlap (both tools), padding, hero assertions (rule 18). Anything not measured is written NOT MEASURED.
2. **Plan:** name the defect each change targets. Test alternatives where they differ: A keep islands and repack, B straighten/align, C symmetry or stacking (only if the policy allows it). Dry-run first and store the result; apply only the changes whose dry run passed.
3. **Backup:** save the UVs (`foreach_get` to JSON or npz) before every step, one restore point per step.
4. **Execute, then read back from Blender:** a script that ran without error proves nothing.
5. **Compare:** same table after the change, with deltas. Pack scales all islands uniformly, so re-measure everything, not only the changed islands.
6. **Validate:** checklist below, geometry unchanged, rule 18 assertions, texture-preservation (rule 15). Roll back a step that worsens any metric.
7. **Report:** deltas, what is unchanged and why, what was not verified. If nothing changed, say so with the reason.

No verified procedure yet for UV straightening or for transferring seams from a reference mesh's UVs: ask the user what they expect instead of guessing.

## Recipes

### Cut seams at material boundaries, unwrap, and pack several objects into one atlas

Material split of a reference mesh that uses a colour-palette texture: sample the palette at each face's UV, classify the colour into a few groups, then copy the groups to the target mesh (match faces by sorted vertex indices, not by face index or position).

```python
import bpy, bmesh, math

def mark_seams(obj, sharp_deg=40, clear=True):   # clear=False when seams already exist (rule 9)
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me)
    for e in bm.edges:
        if clear: e.seam = False
        if len(e.link_faces) == 2:
            f0, f1 = e.link_faces
            if f0.material_index != f1.material_index:
                e.seam = True
            elif e.calc_face_angle(0.0) > math.radians(sharp_deg):
                e.seam = True
    bm.to_mesh(me); bm.free(); me.update()

def unwrap_pack(objs, margin=0.004):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=0.001)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=margin, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
```

Gotchas, overlap-check code and MCP pitfalls: see [references/uv-production.md](references/uv-production.md). Rename every object's UV layer to the requested name (e.g. `map1`), keep exactly one layer, and pack all objects in one call so they share one atlas.

### Create front-projected UVs from world X/Z bounds

```python
import bpy

def assign_front_projected_uv(obj_name, uv_name='UV_front_projected'):
    obj = bpy.data.objects[obj_name]
    mesh = obj.data
    uv = mesh.uv_layers.get(uv_name) or mesh.uv_layers.new(name=uv_name)
    mesh.uv_layers.active = uv
    xs = [v.co.x for v in mesh.vertices]
    zs = [v.co.z for v in mesh.vertices]
    minx, maxx = min(xs), max(xs)
    minz, maxz = min(zs), max(zs)
    dx = max(maxx - minx, 1e-8)
    dz = max(maxz - minz, 1e-8)
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            uv.data[li].uv = ((co.x - minx) / dx, (co.z - minz) / dz)
    mesh.update()
```

### Map a mesh to a rectangle in an atlas

Atlas rectangle is `[u0, v0, u1, v1]` in normalized UV coordinates. Use this after creating local 0–1 UVs.

```python
def remap_uv_rect(obj_name, rect, uv_name=None):
    obj = bpy.data.objects[obj_name]
    layer = obj.data.uv_layers.get(uv_name) if uv_name else obj.data.uv_layers.active
    u0, v0, u1, v1 = rect
    for item in layer.data:
        u, v = item.uv
        item.uv = (u0 + u * (u1-u0), v0 + v * (v1-v0))
    obj.data.update()
```

### Image texture material with correct color spaces

```python
import bpy

def image(path, colorspace):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    return img

def make_pbr_texture_material(name, basecolor, roughness=None, normal_or_bump=None, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image(basecolor, 'sRGB')
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if alpha and 'Alpha' in bsdf.inputs:
        nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
        mat.blend_method = 'BLEND'
    if roughness:
        r = nt.nodes.new('ShaderNodeTexImage')
        r.image = image(roughness, 'Non-Color')
        nt.links.new(r.outputs['Color'], bsdf.inputs['Roughness'])
    if normal_or_bump:
        btex = nt.nodes.new('ShaderNodeTexImage')
        btex.image = image(normal_or_bump, 'Non-Color')
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.02
        nt.links.new(btex.outputs['Color'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return mat
```

### Collapse every object to one material (Texture_grp: 235 meshes, `lambert1` -> `M_Miniport`)

Inspect first (slot combos per object, nonzero `material_index`, shared mesh data, whether the name is taken). Then, in Object Mode:

```python
import bpy
objs = [o for o in bpy.data.objects['_Texture_grp'].children_recursive if o.type == 'MESH']
mat = bpy.data.materials.get('M_Miniport') or bpy.data.materials.new('M_Miniport')
mat.use_nodes = True
b = mat.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1); b.inputs['Roughness'].default_value = 0.7
for o in objs:
    o.data.materials.clear(); o.data.materials.append(mat)
    for p in o.data.polygons: p.material_index = 0
    o.data.update()
```

Read back: users = object count, one slot per object, UV layer count unchanged. The old material is left with 0 users (purged on save). Do this only when every object had one material, or the user asked to merge several: rule 7 keeps seams that were cut at material boundaries.

### Bake target setup

Blender baking requires a UV map and an active Image Texture node or color attribute as the bake target. Use Cycles for baking.

```python
import bpy

obj = bpy.data.objects['GEO-target']
bpy.context.scene.render.engine = 'CYCLES'
img = bpy.data.images.new('BAKE_target', 2048, 2048, alpha=True)
mat = obj.data.materials[0]
mat.use_nodes = True
node = mat.node_tree.nodes.new('ShaderNodeTexImage')
node.image = img
mat.node_tree.nodes.active = node
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=16)
img.filepath_raw = '/tmp/bake_target.png'
img.file_format = 'PNG'
img.save()
```

## Closed/extruded surface coverage gate

For closed or extruded assets, do not stop at front projection. Use `closed-surface-uv-coverage` to verify front cap, back cap, and sidewall material/UV/generated coverage separately. Back/side curve overlays are accents, not texture fill.

## Validation checklist

- [ ] Geometry gate passed before UV work (no inverted/duplicate/zero-area parts); unique-face 3D area reported.
- [ ] UV layer exists and is active.
- [ ] Checker texture shows no obvious stretching on front-facing parts.
- [ ] Atlas rectangles are per-part, not whole-atlas everywhere.
- [ ] Seams exist on every material boundary: no UV island contains faces of two different materials.
- [ ] No flipped UV faces (except copies of mirrored/reversed parts that are stacked on purpose), all UVs inside 0-1, one UV layer with the requested name.
- [ ] `uv.select_overlap` selects 0 faces per object and the triangle-pair test finds 0 partial-overlap pairs, including inside one island; exact stacks (if any) reported separately as face/pair counts.
- [ ] Stretch reported as % of area with Jacobian anisotropy above 1.25 and above 1.5 (density CV misses one-direction stretch), together with the per-face density spread (anisotropy alone misses crushed density); see reference sections 11 and 14.
- [ ] Hero-face assertions (rule 18) re-run after the last pack and passing; "front" defined by normal.
- [ ] Zero-overlap projects: 0 negative-area faces, 0 stacks, unique UV per face.
- [ ] Every unmeasured item listed as NOT MEASURED in the report.
- [ ] Deliberately stacked/mirrored islands: overlap checks run on unique faces only; copy count and intentionally flipped face count reported; bake caveat stated.
- [ ] World-space texel density reported per object; spread across objects small; max per-island density CV reported and islands above about 0.2 inspected.
- [ ] Layout exported/viewed and checker viewed from at least 4 angles (including underside/inside); areas not seen are listed in the report.
- [ ] Islands narrower than about 6 px at the target resolution counted and reported (warning only).
- [ ] Vertex/face counts and positions unchanged from before the UV work.
- [ ] No claim that a bake artefact is fixed until a bake confirms it.
- [ ] Roughness/bump/normal/lightmap color spaces are Non-Color.
- [ ] Alpha material has blend mode set and no black backing plane.
- [ ] Base GLB embeds/exports expected images and excludes reference planes.
- [ ] A front overlay render confirms the texture aligns with the source template.
- [ ] Scoped edits: loops outside the scope are identical to the backup (count of differing loops = 0, per object); exported to a NEW file name, nothing overwritten, scene state (unsaved UV changes) told to the user.
- [ ] Tubes/ropes: stripe or checker preview shows stripes running along the tube with one handedness on every rope; per-face density reported as min / p5 / median / max and % faces at or above the target (rule 23).
- [ ] `select_overlap` run over all meshes after the last write, counting only the faces you changed (rule 24).
- [ ] Island count and shell floor reported before and after (rule 19); exact stacks reported per object, with the ones left stacked named (rule 26).
- [ ] Objects named by the user identified by viewport/screenshot, counts taken from data (rule 27); selection, active object and mode restored, and a moved viewport mentioned.
- [ ] One-material requests: users = object count, one slot per object, `material_index` all 0. (Backup meshes with a fake user can keep the old materials alive: judge by slots and users on the live objects.)
- [ ] Before the pack: `uv_mismatch` = (0, 0) on every object (rule 28); after: UV-island count equals seam-island count (representative count when stacked).
- [ ] Padding measured in px on a raster of the representative faces (labels by UV edges) and equal to the target (rule 29).
- [ ] Stacked assets: orbit statistics, unique-area ratio, partial overlap 0, exact-stack faces equal to the `select_overlap` count, flipped faces equal to the intended count (rules 30; reference 18.6).
- [ ] Tiling textures: gravity share reported as two numbers (up above 0.9 / above 0) together with island count and shell floor (rule 31).
- [ ] Hand-off to the texture step done in order: one material, new FBX, project `new` + `bake`, triangles/parts/baked maps read back, delegated to the TextureCraft workspace (rule 32).
- [ ] Temporary checker material nodes, image and viewport changes removed and restored; node lists read back (reference 18.8).
- [ ] After every pack, move, scale or relocation: exact overlap pair set compared with the state before the step, 0 new pairs between different units (rules 36, 38); the user's selection, mode and viewport restored (reference 6).
- [ ] Per-class density reported as p5 / median / p95 after any non-uniform step (rules 39, 41); restore point of this step on disk in the project folder, user asked to save the `.blend` under a new name (rule 42).
- [ ] Material split: every part compared side by side with an enlarged concept crop; guessed parts and colours the mesh cannot hold are listed; slots and `material_index` backed up; UVs unchanged (rule 51).

## Topic map (where each topic lives)

- Seams, unwrap methods, folded islands, islands floor: workflow steps 3-4, rule 19, reference 1, 2, 14, 15, script `references/tree_unfold_uv.py` (tested headless on Blender 5.3).
- Packing, margin, texel density, density budget, hero faces, density boosts: workflow steps 5-6, rules 18-20, reference 3, 12, 13, 17.3.
- Overlap, stacks, mirror UV, unstacking identical parts for AO: rules 8, 14, 17, 24, 26, reference 4, 11, 12, 17.1.
- Which UVs to keep, identifying objects: rule 27, reference 15, 17.2. One-material merge: recipe above, reference 17.4.
- Rope/tube/coil strips, packing into free space: rules 21-23, reference 16, `references/rope_strip_uv.py`.
- Material/texture node setup, colour spaces, alpha decals, bake target: recipes above, rules 1-6.
- Palette-lookup UVs and texture preservation: rules 9 (exception), 15, reference 2.
- Layout/checker views, QA without touching the scene, MCP pitfalls, crash recovery: reference 6, 10, 16.5, 16.6, 18.8.
- Tiling-texture orientation (gravity unfold), weld, pack margin calibration, C4 stacking, flag/thin slab UVs, hand-off to the texture step, Watchtower mistakes: rules 28-32, reference 18, scripts `references/gravity_unfold_uv.py`, `orbit_stack_uv.py`, `uv_qa.py` (Blender 5.3 over the MCP; dry run reproduced the session numbers).
- Curved tiling hull, locking tiling rotation in a pack, filling and relocating islands in a full atlas, unstacking with scale-down, equal-density ropes, safe overlap verification: rules 36-42, reference 20 and 6 (Level_5 MCP pitfalls), script `references/atlas_fill.py` (FFT placement, `pair_set`, `new_cross_pairs`; tested headless read-only on the Level_5 file: fits at 1.0 in 0.1-0.2 s, 0 new exact overlap pairs).
- Concave n-gons vs texture app triangulation, xatlas mirroring, weighted repack for strips, camera fit to a concept, render script pitfalls, masked style measurement: rules 43-50, reference 21, scripts `references/concave_faces.py`, `references/camera_fit.py` (camera_fit reproduced az 32.7 / el 20.8 / rms 12.8 on the session data; concave_faces uses the same code as the session scripts, not re-run as a module).
- Splitting materials to match a concept, reading concept colours, ship part grouping: rule 51, `references/material-split.md`.
- Not covered by any measured session yet (no data, so no procedure): Unity import checks, normal/AO/roughness/metallic bakes, hand-painted workflow. Ask or measure; do not invent.

## Sources distilled

- Blender Manual: UV/Image texture workflow requires material nodes for rendered texture output.
- Blender Manual: Image Texture node uses active UV map when Vector is unconnected.
- Blender Manual: Cycles baking requires a UV map and active Image Texture/Color Attribute target.
- Blender Manual: glTF exporter supports meshes, UVs, textures, and materials based mainly on Principled BSDF.
- Khronos glTF PBR: base color, metallic/roughness, normals and related maps are core concepts for realtime transfer.
