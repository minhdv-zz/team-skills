# Splitting materials to match a concept

Source: Level 3 pirate ship, 2026-12-22. The first split needed three rounds of user corrections. Tags: [User] = corrected or confirmed by the user, [Verified] = read back from Blender, [Inferred] = my reading, not confirmed.

## Procedure

1. **Inspect (read-only).** Visible meshes, slots, `material_index`, modifiers, UV layers, half models. Draw a contact sheet with one object highlighted per cell, because names such as `treasure chest 3d model.024` say nothing.
2. **Crop and enlarge the concept, 5x or more, for every part and every view that shows it:** stern box, windows, rails, straps, bow, mast tops, mast feet. Do this BEFORE assigning anything. The full sheet is too small to read these parts.
3. **List the materials by substance, not only by colour.** The same yellow was rope and gold trim: two materials [User]. Confirm the list with the user.
4. **Split per face.** For each object ask whether the colour changes at corners, along its length, across the waterline, or between frame and infill. One object often holds several materials.
5. **Back up** slots and `material_index` per object to JSON, then assign. Change slots and `material_index` only: no mesh edit, no UV edit. `materials.clear()` resets the indices, so write them again afterwards.
6. **Check part by part:** put the enlarged concept crop beside a close view of the same part. Face totals and "no empty slot" say nothing about colour. After one correction, check the neighbouring parts in the same crop.
7. **Report** the parts that were guessed, and the concept colours the mesh cannot hold because no edge loop exists there (gold mast caps on Level 3). Ask before cutting the mesh.
8. Remind the user to save. Edits made through Python left `bpy.data.is_dirty` False, so Blender may not ask on close [Verified].

## Reading colour from the concept

- Sample the median of a small box when wood and black look alike, and compare with reference boxes. Level 3: corner post 90/67/59 (wood), black trim 42/41/40.
- Do not trust pixels in shadow. The bow floor read 70/40/30, I chose brown wood, the user corrected it to red. In shadow, follow the material of the connected neighbouring faces, or ask.

## Mistakes made and the rule for each

| Part | Wrong | Right | Rule |
|---|---|---|---|
| Window panes [User] | glass only on the largest backing face, arch panes stayed gold | every pane behind the bars is glass | list all backing faces, never pick by largest area |
| Band between stern rail and top beam [User] | all black | red planks, short gold posts at the corners | split at the corner posts |
| Stern window box [User] | all gold | gold panel, dark wood corner posts | split posts from panel |
| Vertical hull straps [User] | red down to the keel | red above the waterline, black below | a part crossing the waterline changes where the hull changes |
| Bow floor [User] | grey deck, then brown | hull red | "faces up = deck" is not a rule: check main deck, poop and bow floor separately |
| Thin square bar at the bow (`AO_Fix`) [User] | wood | rope | compare the cross-section with known ropes, ignore the object name |
| Rope wraps and stays [User] | same material as gold trim | own rope material | group by substance |
| Bow crossbeam (`Cube`) [Inferred from the concept] | wood | black | check the neighbours of a corrected part |

## Level 3 grouping (starting point for similar ships; the concept decides)

- **Hull_Red:** upper hull, bow floor and bulkhead, planks under the stern rail, balusters, straps above the waterline.
- **Hull_Black:** lower hull, keel and stem, gunwale rail, stern rails, bow crossbeam, underside of the window box, straps below the waterline.
- **Wood_Dark:** masts, yards, bowsprit, window box corner posts.
- **Rope:** stays, every wrap and ring on masts, yards and bowsprit, the thin bow bar.
- **Gold:** rail clamps, bow scrolls and corner blocks, window box panel, beams and frames, short posts above the box. The bow scrolls stayed gold because the user did not mark them; not explicitly confirmed.
- **Deck_Gray:** main deck and poop deck.
- **Window_Glass:** all panes.
- **Flag_Black:** only when a flag mesh exists.

## Next steps

Seams at material boundaries: rule 7. If the user chose to keep the UVs, count the islands that mix materials and report them. One material for the texture hand-off: rules 32 and 50 (keep the split `.blend` for the masks).
