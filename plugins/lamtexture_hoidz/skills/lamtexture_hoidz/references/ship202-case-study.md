# Ship202 (pirate ship level 2, half hull + mast, 2026-12-08): what worked and what cost rounds

Project: `~/Documents/TextureCraft/ship202/Ship202_vN.tcraft` (+ `Ship/texture_ship202/`), mesh `s_0202_new.fbx` (hull half `body.003` 258 UV islands, mast+yards+rope `base.002` 109 islands, cannon-port frame `osung201.004`; the three objects already had non-overlapping UVs). 23 versions in one long session. Scripts in `scripts/ship202/` (paths inside are absolute to that job: copy and edit).

## Pipeline that worked
Run order: `islands_world_dump.py` -> `classify_islands_example.py` -> `split_by_class.py` (blender -b --python x.py -- args) -> `texturecraft-cli new` + `bake` -> `posmap_all.py <split.fbx> <out.npz>` -> `atlas_planks_example.py` -> import atlas in the app -> export baseColor -> `zbins_tone_by_height.py`. All paths inside are absolute to the Ship202 job: edit them.
1. **Split by UV island, not by guess.** `islands_world_dump.py` (headless Blender: per island face ids, world bbox, normal, area) -> table -> classify with explicit island ids + geometry rules (`classify_islands_example.py`: rivets = small islands, rail posts = small vertical cylinders at rail height, window = islands inside three boxes) -> render each class in a flat colour from 3-4 views (temporary Blender scene, not kept as a script) and compare with the reference render -> `split_by_class.py` writes one FBX, 8 parts (`ship_hull/deck/panel/metal/wood/rope/trim/window`), one material, face count equal to the source (1758).
2. **World position per UV pixel for everything:** `posmap_all.py` (pos, face normal, part id for the whole atlas in one pass, ~1 min). Every atlas rule (plank layout, painted light, window glow, per-height tone) reads this, not UV coordinates.
3. **Codex swatches** (5 first, then a second hull swatch from the reference): see rule 34. Reference renders came from a headless Blender Workbench render of the reference FBX (ortho, texture colour, flat light).
4. **Layer stack:** fills per part -> SD per class (WARM wood/rope, METAL set for steel: Shadow [0.28,0.20,0.20,0.55], CurvatureOpacity 0.15-0.2) -> one atlas image layer (hull/panel/deck/metal/rope/window) -> SD overlay (#808080, Overlay 45% wood, 55% metal) -> Global AO (Multiply 50%) -> Edge light (Screen 10%, WITHOUT ship_hull/ship_panel).
5. **Numbers:** export baseColor headlessly, per-part medians vs the reference render (a few lines of numpy, not kept), then per-height medians (`zbins_tone_by_height.py`). Final (v23): hull (112,44,13) vs ref (133,55,20) (darker on purpose: painted light), metal (151,132,131) vs (185,155,152), rope (208,143,34) vs (238,165,30).

## Mistakes and fixes (each cost at least one round)
| User said | Real cause | Fix |
|---|---|---|
| "nó bị cong quá, chỉnh theo view 3D chứ không phải gán vào UV" | planks laid on the hull cross-section arc (bowl-shaped) | lay by world height, planks follow the sheer only |
| "sát nhau thế này" (two lines side by side) | (1) swatch has a ~5 px bright lip right under each seam (rows t+2..t+9 after alignment), (2) a code groove drawn 3 px off the swatch groove, (3) a keel-wrap ramp squeezed one plank to 1/6 width | align swatch seams to k/6, copy the plank's own colour over the lip rows, drop the code groove, drop the wrap |
| "tự dưng đang thẳng đến cuối kiểu bị bóp vào" (twice) | height normalised between keel and sheer: depth falls 0.87 -> 0.47 at the stern, planks narrow to 55% | planks by absolute height + sheer offset, constant width |
| "cho texture ván trên giống ván dưới", "chưa giống?" | top hull planks 22% darker/redder than mid hull, cabin planks 12% lighter, cabin used another plank size and its own grid | per-height tone table, one v grid for hull, transom and cabin, same plank width |
| "đang làm thân gỗ mà thêm cái chấm đen kia vào làm gì" | I painted a cannon hole on the hull on my own | removed; the cannon is a mesh added later. Never add detail that was not asked |
| "em xem texture tier 1 mà làm theo" then "giảm bớt detail" | tier 1 is calm: few staggered butt joints, tone variation small, deck planks straight with nail pairs | see rule 37 |
| "làm xấu thế so với tier 1" | flat albedo, no depth | painted light from smoothed normals + gradient toward the keel + contact shadow where metal meets wood + AO 50%; rivets get volume from the same light |

## Reference quirks
- The reference model (`reff`) has long continuous planks, no butt joints; the 2D ref image 8 has convex planks (lit top edge) and strong tone changes; tier 1 has sparse butt joints and nail pairs. The user's LAST instruction decides which to follow.
- The mesh is half a hull (mirrored in Unity): one side is open, the inside shows hull class pixels from behind.
- After a view reset the app can render a UV checkerboard for one frame: set `viewport.view baseColor` again and shoot twice.
