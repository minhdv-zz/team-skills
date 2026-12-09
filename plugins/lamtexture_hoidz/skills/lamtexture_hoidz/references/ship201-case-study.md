# Ship201 (ship_201_new) case study, fourth session (2026-12-03 and 2026-12-04)

Asset: half pirate ship (one side only, centre line at x = 0), 3786 triangles, one material, 8 parts (ship_hull, ship_panel, ship_deck, ship_trim, ship_wood, ship_rope, ship_metal, ship_window), 234 true UV islands, 2048 atlas. Reference model: `ref` in Blender (full ship, 4096 jpg, brown wood + orange trim + yellow rope). Work files: `~/Documents/TextureCraft/ship201/Ship201_skill_vN.tcraft` (v1-v29) + `skill_v1/` (atlases, swatches), older work in `Ship/texture_ship201/` (Ship201_FINAL_ref*.tcraft).

## Version log (what changed, why)
| Ver | Change | Lesson |
|---|---|---|
| v1-v2 | tone-per-island overlay (Overlay 45%), global AO, warm edge light on the ref8 look | cheap global layers barely change a flat asset |
| v2-v3 | first Codex swatches (hull, deck, trim, mast, rope) composited per UV class; render medians pulled to ref numbers | Codex image_gen works through `codex exec`; measure and shift medians |
| v4 | staggered boards + herringbone deck made by script | user: "back về" (not what he wanted) |
| v5-v9 | purity cleaning (orange bled into hull/panel islands), welded trim/panel islands, gray leaks, padding, ledge class, mesh `split5` | one UV island = one texture; classes from the mesh can cut an island |
| v10-v16 | Codex plank swatches with butt joints and nail pairs, board size and tone variation, thicker lines, wider boards | "to/nhỏ" and "vừa phải" wording, see SKILL section 0 |
| v17-v20 | planks laid in real 3D distance (position map), then smoothed | straight tiles shear on curved UV pieces; low-poly facets kink the field |
| v19-v22 | rope: bigger strands (misread), then fine strands, darker, more contrast | user meant "too big" |
| v23-v24 | stern platform = deck planks + orange beam, same swatch/scale as main deck | same material = same real size (UV density equal) |
| v25-v29 | hull back to long continuous planks (atlas v35), grooves equalised towards the keel, far-view strength, butt joints as soft gaps on world-y lines | joints are gaps, not black lines; copy the user's demo lines |

## Numbers worth keeping
- UV density main deck = stern platform = 467.9 px/unit (all hull/deck pieces similar).
- Reference medians (side view): trim (230,122,14), hull wood (107,53,17), rope (242,173,51), deck (146,84,46) from the user's top-view sample; user then asked for darker rope: final (185,124,40).
- Groove depth in the ref-projected atlas is uniform (0.27-0.31 relative); the keel looks thinner because the side view foreshortens it 1.44x (|dz| per UV px 2.28e-3 -> 1.58e-3).
- Hull piece: left = sheer, right = keel; 5 grooves, 6 boards across; mean arc across 0.755 units; ship length 3.6 world units (y from -1.85 to 1.73).
- Board sizes at the end: hull 5-6 boards across (~72-108 px), deck tile (1.5,1.0) of an 18-board swatch (~85 px), stern platform identical to deck.

## Mistakes and fixes
| Mistake | Cost | Fix / rule |
|---|---|---|
| Nearest-pixel fill sourced from a dilated region | gray 128 slivers and diagonal streaks | source only from the island, fill along the groove direction, pad 16 px (23c) |
| Class mask differs from the reference (deck-class ledge got deck planks) | orange rail looked wood | decide per piece from the reference/previous atlas |
| Edge light / tone map masked by class tinted a crease | faint orange stripe by the windows | move faces to the dominant class (23c e) |
| Laid tile straight in UV on a curved piece | slanted boards at the bow | 3D position map (23d) |
| Joints on UV rows, 5 px, 50% | slanted black lines ("xấu thế") | world-y lines, 3 px, soft gap (23f) |
| Groove peak detection threshold too strict (1 of 5 grooves) | joints spanned several boards | print the histogram, lower the threshold |
| Planks laid across the ship on the platform | opposite of the concept | look from above before choosing the swatch rotation |
| Read "detail cũng to" as "make bigger" | rope strands 4x bigger, user complained twice | "to" next to a complaint = too big (section 0) |
| `detail_swap13.py` also rewrote the Codex atlas from an old base | lost the new rope if applied | apply only the image you need; keep one script per layer |
| Normal printed from bmesh after `transform` looked like +y for a horizontal plate | wrong orientation guess | use world coordinates of the vertices |

## Tools built here (all in `scripts/ship/`)
See `scripts/ship/README.md`.

## Session 2026-12-04: v36-v48 (feedback rounds on the finished orange model)
Work files: `~/Documents/TextureCraft/ship201/Ship201_skill_vN.tcraft` (10 newest kept), scratch atlases in `skill_v1/`, mesh now `ship201_split6.fbx` (rope ring moved to metal). Scratch scripts of this session were folded into `scripts/ship/` (README, "Added in the v36-v48 session").
| Ver | User said | Cause (measured) | Fix | Lesson |
|---|---|---|---|---|
| v36 | mast, yards, bowsprit "gợn gợn" | Edge highlight (70), Edge light (51), SD overlay (22), Tone per island (48) react to low-poly cylinder facets; the atlas wood was already flat (std 1-2) | `ship_wood` removed from those 4 masks; atlas wood blurred, mast pulled to (178,98,19), 14% edge-darkening on wide pieces | rule 28 |
| v37 | "thêm detail gỗ" then "vẫn nổi?" | bowsprit = two UV pieces of different colour (hard two-tone), grain too strong on thin pieces, and the layer still showed an OLD atlas (same file name) | one colour per object, no edge-darkening on thin pieces, new names | rule 25 (stale image cost 4 rounds) |
| v38 | "cho đồng màu với cột to nhất" | yards and bowsprit lighter than the main mast | every wood piece shifted to the mast colour | |
| v39 | stern hull curved band next to the strip | piece 9 = dark patch + lighter filled outside | rows of the patch extended along the row, board tone variation kept 40% | `piece_extend_patch_example.py` |
| v40 | orange sliver / dark smear next to the stern strip; rails not in sync | strip pieces 6 and 7 had brown fringes; top edge of piece 3 had a band 8% lighter; 81 orange pieces differed (std R 5.3, G 7.3) | fringe cleaned, band flattened, layer 48 hidden, all orange pieces synced to (230,122,13) (std R 0.8, G 2.2) | rule 26 |
| v41 | "chưa đồng nhất" (panel rail flat vs trim rail) | edge highlight/light cover trim, metal, window only | WRONG: trim made flat like the panel | user: the odd one follows the rest |
| v42 | "back lại ... cái đó phải theo chỗ còn lại" | | v41 dropped; `ship_panel` added to masks 70 and 51 (`ship_hull` NOT: keel edge tinted orange) | rule 26 |
| v43 | ribs at mast top and yard ends | grain and edge-darkening repeat across the tapered end faces (end 100 px of pieces 230, 233) | amplitude fades to 0 at piece ends | rule 28c |
| v45 | "chỉnh cái dưới giống cái trên" (mast rings) | lower ring = `ship_rope` (6 islands, 48 faces), upper rings = `ship_metal` | islands moved to metal (split6), `file.reimportMesh`, app relaunched, ring painted with the trim swatch | rule 27 |
| v46 | "thêm AO tổng thể" | Global AO mask level 0.5 / softness 0.25 selected almost nothing | level 0.9, softness 0.7, opacity 0.55 | rule 30 |
| v47 | "sao lại lệch nhau rồi" (stern, right of strip) | NOT AO: a 12% tone step inside one board of piece 9 (atlas rows 1171-1219 = 65, 1231-1267 = 58) | rows 1224-1266 lifted to the upper tone | rule 29 |
| v48 | "chỉnh các rãnh này theo bên trái" | right grooves 5 px wide, depth 0.61; left 11 px, depth 0.44 with a lit lip | left median cross-section stamped on the 4 right grooves | `groove_profile_transfer.py` |

## Numbers worth keeping (this session)
- Orange family target (230,122,13) = reference trim (230,122,14); 94 pieces after v42 masks: std R 0.4, G 0.8, B 1.0.
- Stern piece 9 world heights of grooves (z up): 0.245, 0.424, 0.608, 0.783; left grooves at the seam extrapolate to 0.264, 0.436, 0.612, 0.776: aligned within 0.02, so the visible "lệch" was tone, not position.
- Camera that shows the stern panel like the user: yaw 150, pitch 12, ortho distance 1.6, target [0.1, 0.6, -1.5] (TC coordinates).
- Mast ring: pieces 140-145, islands at z 1.242-1.283, centre (0,-0.01).
- Retention: after each saveAs the oldest `_vN` goes (v31..v37 were removed this session); v38-v48 remain at the end.

## Mistakes of this session (do not repeat)
| Mistake | Cost | Rule |
|---|---|---|
| Same atlas file name re-imported, old image kept on the layer | 4 judged-on-stale rounds | 25 |
| Flattened the right thing to match the wrong thing (v41) | one version, user annoyed | 26 |
| Judged a step by toggling layers while measuring the wrong feature (rail edge) | 2 rounds | 29 |
| Added `ship_hull` to edge masks | orange keel edge | 26 |
| Updated skill/memory only partly and did not report it | user had to ask twice | after a feedback round: write skill + case study + memory in the same turn and say so |
