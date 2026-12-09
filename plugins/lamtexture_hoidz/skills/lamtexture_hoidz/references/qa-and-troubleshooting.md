# QA checklist, decision trees, failure patterns (TextureCraft)

## Checklist before saying "done"
- [ ] The file I edited is a NEW copy; the original is untouched and backed up; the user knows which file to open.
- [ ] `session.inspect`/`info`: the app's `path` is the file I think it is; `modified` is understood.
- [ ] User's layers present, same order, same visibility (`layer.list` before/after). Reference layer still hidden if it was.
- [ ] Nothing from "reference only" images is used as a source (check `fill.sources` of my layers: no `image` entries).
- [ ] Bake maps still listed per texture set; triangle count unchanged; no rebake unless asked.
- [ ] Views captured: front, 3/4, back, zoom on each changed region (viewport screenshot or CLI render); retaken if the first was stale.
- [ ] Each region compared with the concept for hue and value; numbers for what was measured, "looked at" for the rest.
- [ ] No unexpected colour on small parts (lamp bracket, rods, rivets), on the back side, or on the second texture set.
- [ ] Shading layers: no milky cast, no pink on neutral materials, nothing washed out.
- [ ] Layer stack listed after each batch: names, ids, no duplicates.
- [ ] View set back to Base color (`viewport.view {mode:"baseColor"}`) after looking at mesh maps; judge only in Base color (SKILL.md rule 10).
- [ ] Temporary files (screenshots, renders, scratch projects) are outside the user's folders or deleted.
- [ ] Handoff states: file path, parts used, what is baked into baseColor (shading layers), what is UNVERIFIED (engine, other channels).

## Decision tree: colour in the wrong place
1. Is the region a part of the mesh? -> list `parts`; geometry mask only knows parts.
2. A part holds several materials -> split the mesh (`region-split-workflow.md`); generators will not separate them.
3. Wrong island class after a split -> list the island's centre, size and face count; adjust `classify`, re-split from the ORIGINAL mesh, not from the previous split.
4. Wrong colour on a part -> check which layer paints it (hide layers one by one with `layer.visible`; restore).

## Decision tree: model looks washed out / wrong tint
1. Hide the shading layers one at a time: Screen layers above ~15% wash out; Multiply layers with reddish colour tint neutral parts.
2. Lower opacity before changing colours.

## Decision tree: render or screenshot fails or looks stale
- `render` error "the GPU renderer failed": wait ~5 s, retry (it fails while the app uses the GPU).
- Screenshot shows the previous state: take another after a moment.
- MCP "authentication failed": the app now has a token; use `scripts/tc_control.py` or re-register the MCP with `--token`.
- MCP "cannot connect to 127.0.0.1:7878": the app is not running; check `ps`, launch it (with the file as argument).
- MCP "works in headless mode only": do it with the CLI on a copy.

## Failure patterns seen (this project)
- Wrote edits into the file the user had open, they saved the old state on top (lost work). -> always a new name.
- Turned on a hidden reference layer the user had hidden on purpose; and used the reference image as a colour source after they said "reference only". -> do neither; if told, remove what was added.
- Tried to segment materials with AO/position generators and ID colour selection: patchy, unusable. -> split the mesh into parts.
- Opened a scene by asking the user to click, when relaunching the app with the file was possible. -> relaunch (app was closed by the user; do not kill a running one).
- Reported "can't connect" without checking whether the app was running or a token was needed.
- Left experimental layers in the project; removed them with `layer.remove` by id. -> remember ids returned by `layer.add.*`.
- Saved render/preview images into the user's project folder. -> /tmp, or delete.
- Viewing mesh maps and forgetting to return to Material view.

- Entered fill colours as if sRGB: every colour came out pale and desaturated; converting to linear fixed it. Calibrated fills against the concept with the shading layers on and pushed some channels to 255/0 (lamp, roof): lower the shading, do not clip.
- Neutral gate shading with warm brown shadow/AO colours turned the steel pink-brown: use neutral/cool shading colours for steel.
- Lit-view yellow looked lime green next to the concept's warm glow although the baseColor view matched: check lit and baseColor views, then warm the fill (255,215,75).
- A median over a small box sat on the roof highlight (244 R) while the whole roof averaged 210: use large boxes for shaded regions.

## Carried over from the Substance skill (principles, not API)
- Measure, do not judge by eye: sample mean colour per region against the concept; a visual pass once missed 25-30% value errors.
- Review one region at a time and at several angles.
- Keep previous versions; rollback is cheap when the layers are non-destructive.
- Do not paint detail the geometry does not have unless asked.
- Say what is baked into baseColor, and what is unverified.

## Failure patterns added by the long session
- Judged colour in the lit Material view against a lit concept: 20-30 level errors. -> measure in baseColor view.
- Hand-drawn skull/emblem (PIL) rejected; user wanted the 2D GPT agent. -> `2d-gpt-agent` skill.
- Gold/glass parts held other materials (window bars, flagpole shaft, gate planks/straps/studs). -> split by connected component (SKILL.md 4.3.1) instead of recolouring regions.
- Frame of a banner coloured only on its front faces. -> fill every face of the frame (front, outer, inner) from the UV polygons.
- Spill/glow painted on stones that share UV with other stones: appeared everywhere. -> keep position-dependent effects off overlapped parts.
- Variation 42-90% and Clouds on brick: stones/brick looked patchy. -> 18-25% per-island, no noise on bricks.
- `pkill -f "texturecraft --control PORT"` inside a shell command killed the shell (exit 144) and left no app. -> kill by PID, launch with `setsid nohup`.
- MCP showed `CONNECTION_CLOSED` after the app was closed; adding the server at project scope hid it from other folders. -> relaunch app, `claude mcp add -s user`, `/mcp` reconnect.
- Material layer failed with "version 2" / "could not cook". -> v1 patch + `materialcraft-cli` shim (material-layers-and-effects.md).
- After a mesh edit the old bake no longer matched. -> rebake at the set resolution, re-cook material layers.
- Screenshot sometimes stale. -> take it twice with 2-3 s between; return the view to Material and a overview camera before saving.
- A user layer vanished from the open app (history showed "Remove layer") between my listing and my save. -> list the user's layers again before `file.save`; if one is missing, report and offer restore from the previous version file.

## Failure patterns added by the tower/gate third session
- Global-layer tuning (AO, edge light, key light, hue overlay) did not give the richness the user compared to Miniport. -> per-island/per-face tone map, per-piece tile, glow depth, concept-based colours (SKILL.md 6.7).
- Edge light 22% washed out; white Soft-light key light flattened; orange key tinted stone pink. -> 8-12% edge light, no `direction` key light (6.8).
- Hue-tilt image at Soft light 100% = garish stones. -> about 20%; tone image Overlay 0.3-0.7.
- Used the sibling's saturated palette on a more neutral concept. -> measure the concept (8.2).
- Brick: Normal tint 75% flattened the tile; high-G Multiply made it olive. -> darker mortar in the tile, neutral Multiply, tint <= 30% (5.7).
- SD base colour edited under a tile layer / to a similar luminance = no visible change. -> read the current value and the layers above first.
- Layer recoloured to steel kept WARM shading: brown cast. -> switch the shading set too.
- Small bolts pale pink from curvature highlights. -> `CurvatureOpacity` 0-0.1; exclude tiny islands from the tone mask.
- Atlas local-contrast metric ignored per-island tone. -> use saturation, hue entropy, region medians and eyes.
- A reference atlas PNG compared with a screenshot. -> compare like with like (export both).
- Studs were in the wood class. -> `list_islands.py` signature + temporary colour layer, `move_parts.py`, reimport on a copy (4.3.3).
- App opened by the user without `--control`, later closed by them. -> 10.3 (ask, kill by PID, relaunch with `launch.sh`; check `ss -ltn`).
- Helper function took the blend mode and the generator mode under one name (TypeError, nothing half-created). -> pass generator kwargs as a dict.
- A background-task notification was for a different task than assumed. -> read the task id.
- Reviewer's colour numbers were estimates. -> measure the region it points at before editing.
