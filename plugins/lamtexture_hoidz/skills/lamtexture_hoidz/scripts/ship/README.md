# scripts/ship: tools built on Ship201 (run with `uv run --with pillow --with numpy --with scipy python x.py ...`, Blender ones with `~/apps/blender/blender -b --python x.py -- ...`)

Checks (run after every atlas change)
- `uv_piece_labels.py <split.fbx> <out_dir>`: label true UV islands (union-find over shared UV edges) -> piece_labels.png + pieces.json.
- `uv_piece_check.py <baseColor.png> <labels_dir> <sheet.png>`: flags pieces with two solid colour regions (orange next to brown), contact sheet, exit code = number flagged.
- `uv_mixed_islands.py <split.fbx> out.json`: islands containing more than one part/class.
- `uv_island_purity.py <atlas> <layout> <out>`: removes foreign colour from wood islands (needs the class layout).
- `uv_layout_classes.py <split.fbx> <out.png>`: UV layout filled per class colour.
- `uv_density_check.py <fbx>`: UV px per world unit per piece (same material must match).

Mesh/UV helpers
- `move_minority_to_dominant.py <in.fbx> <out.fbx>`: moves minority-class faces of mixed islands into the dominant part (then `file.reimportMesh`).
- `uv_position_map.py <fbx> <part> <out.npz>`: world xyz per UV pixel (for texture layout in real distances).

Atlas builders (examples to copy and edit, paths are absolute to this machine)
- `composite_class_atlas.py`, `swap_class_swatches_example.py` (planks: tile, `vary` per-board tone, `thicken` lines, `warped_main` 3D layout), `build_clean_atlas_example.py` (purity + padding + gray sweep), `fill_piece_from_neighbour.py`, `fill_piece_with_swatch.py`, `rope_swatch_example.py`, `stern_platform_example.py`, `groove_equalize_example.py` (grooves, keel compensation, joints as soft gaps).
- `wood_smooth_example.py` + `wood_grain_example.py` (mast/yards/bowsprit, ship_wood): first blur the Codex wood pieces (masked gaussian, no grain), then add soft long grain (periodic across the piece so the cylinder seam matches, smoothed piece bounds), slight edge-darkening only on wide pieces. Thin pieces: no edge-darkening. Wood must be excluded from edge light/highlight, SD overlay and per-face tone map layers or the low-poly cylinders show vertical streaks.

Added in the v36-v48 session (all tested on Ship201; the *_example files keep job-specific ids and need editing)
- `uvprobe.py`: screen pixel -> atlas (x,y) -> piece id, through the live app (UV encoded into colour). Use it before every edit that starts from "this spot on the screenshot".
- `move_pieces_to_part.py <in.fbx> <out.fbx> <labels.png> <id,id,..> <src_part> <dst_part>`: moves the UV islands inside the listed label pieces to another part (e.g. a rope ring that must be metal). Then `file.reimportMesh` on a copy, relaunch (10.3), re-measure.
- `piece_means_measure.py` + `piece_means_sync.py`: per-piece colour on the exported baseColor, then shift the pieces to one target in every atlas that carries them (colour sync of one material family).
- `groove_profile_transfer.py`: copy groove width/depth/lip from one piece to another.
- `wood_grain_example.py` (with end fade), `strip_edge_clean_example.py`, `piece_extend_patch_example.py`: job-specific recipes, see their headers.
