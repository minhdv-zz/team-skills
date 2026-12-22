# TextureCraft commands and access quirks (0.6.1)

Every edit is an engine command with a stable id. Exact parameters: `texturecraft-cli commands --filter <word>`. Docs: github.com/storytold/texturecraft (`docs/control-protocol.md`, `docs/features.md`, `docs/parity.md`, `crates/ui-egui/src/keymap.rs`). The lists below are what was actually run unless marked UNVERIFIED.

## CLI (headless)
```
texturecraft-cli info <project.tcraft|mesh|builtin:id>      # JSON: texture sets, parts, baked maps, layers, uv report
texturecraft-cli commands [--filter text]
texturecraft-cli run <input> <command-id> [params-json] [-o out.tcraft]
texturecraft-cli batch script.json     # {"open","steps":[{"id","params"}],"save"} or a bare list
texturecraft-cli render <input> out.png [--size WxH] [--view 3d|2d] [--camera name] [--yaw] [--pitch] [--samples n] [--cpu]
texturecraft-cli export <input> <dir> [--preset] [--format] [--padding] [--size]
texturecraft-cli bake <input> [-o out] [--resolution px] [--maps ids]     # only when the user asks
texturecraft-cli mcp [--bridge port] [--token t] [--read-root d] [--write-root d]
```
`batch` stops at the first error and returns `{completed, failed:{index,id,error}}`. With `open`+`save` the same file name saves in place: use a copy as `open`. Builtin meshes: material_ball, sphere, cube, rounded_cube, cylinder, torus, plane, crate, udim_plane.
Paths given to commands (`file.reimportMesh`, render, export) should be absolute in headless mode.

## Live app
- Launch: `texturecraft --control 7878 [file.tcraft]`. It prints `control token written to /tmp/texturecraft-control-7878.token` and listens on 127.0.0.1:7878. Under X, `DISPLAY=:0` was set.
- Protocol: JSON lines, replies `{"id","ok":true,"result"}` or `{"id","ok":false,"error"}`. First `{"id":0,"method":"auth","params":{"token":"..."}}`. Methods: `command.run {id, params?}` (every command in the list below), `session.inspect`, `ui.inspect`, `viewport.screenshot {view?}` (base64 PNG), `ui.screenshot`, `ping`, `methods`. Calling a command id directly as a method fails ("unknown method"). `scripts/tc_control.py` wraps this (`inspect`, `cmd`, `shot`, `raw`).
- `color` also accepts a hex string per the protocol doc (`"#336699"`); the scripts here use 0..1 triples.
- MCP bridge tools (names as in this setup): `session_inspect`, `command_run`, `command_batch`, `viewport_screenshot`, `viewport_render`, `ui_inspect`, `ui_menu_invoke`, `project_save`, `textures_export`, `bake`, `paint_stroke`, `resource_import`, `material_load`, `mesh_import`, `mesh_reimport`, `project_open`.
- Refused in bridge mode: `project_open path`, `mesh_reimport path` ("works in headless mode only"). `ui_menu_invoke file.open` only works if the app is reachable; it opens a dialog you cannot drive. Relaunch the app with the file instead, or do the file operation with the CLI on a copy.
- If the MCP was registered without a token and the app now requires one, the MCP tools fail with "authentication failed"; use the raw socket, or re-register with `--token` (takes effect after restarting the Claude session).
- The MCP server is started once per Claude session; if the app restarts on the same port the old process reconnects per call.

## Viewport navigation (for the user and for reference)
Alt+LMB orbit, MMB (or Alt+MMB) pan, wheel (or Alt+RMB) zoom, `F` frame, `M` material view, `C`/`Shift+C` next/previous channel, `B`/`Shift+B` next/previous mesh map, `F1`/`F2`/`F3` 3D+2D / 3D / 2D, `F10` rendering mode, `[` `]` brush size. LMB paints: orbit needs Alt.
- `viewport.nextMeshMap` cycles: normal, worldNormal, id, ambientOcclusion, curvature, position, thickness. `viewport.displayMaterial` returns to the material view. Restore the view after looking at a map.

## Verified commands
| Task | Command and params |
|---|---|
| Select texture set | `textureSet.select {ts}` ; `textureSet.list`, `textureSet.parts` |
| List layers | `layer.list {}` (active set) |
| Select layer | `layer.select {layer}` (new layers are added above the selected one) |
| New colour fill | `layer.add.fill {name, color:[r,g,b], roughness?, metallic?}` -> `{layer:id}` |
| Fill from image | `layer.add.image {name:<resource name>, channel?, projection?: uv|triplanar|planar, scale?}` (uses the user's image: only when allowed) |
| Per-channel blend | `layer.blend {layer?, channel: baseColor|metallic|roughness|normal|height|all, mode?: "Multiply"|"Screen"|"Normal"|..., opacity?, enabled?}` |
| Part mask | `layer.set {layer?, geometryMask:[part names] | null}` |
| Visibility | `layer.visible {layer, visible}` |
| Rename / remove | `layer.rename {layer, name}`, `layer.remove {layer}` -> `{removed:[ids]}` |
| Mask generator | `effect.add.generator {layer?, name?, generator: edgeWear|dirt|thinAreas|curvature|ambientOcclusion|position|direction, level?, softness?, noise?, invert?, mode?(curvature/edgeWear only), sizes?}` -> `{effect:id}` |
| Edit effect | `effect.set {effect, visible?, blend?, opacity?, level?, softness?, invert?, ...}` |
| Smart masks | `mask.smart.list {}` (24 built in), `mask.smart.apply {name, layer?}` |
| Views | `viewport.nextMeshMap`, `viewport.displayMaterial`, `viewport.frame` |
| Undo | `edit.undo {steps?}`, `edit.history` |
| Save | `file.save`, `file.saveAs`, `file.saveCopy` (MCP `project_save {path?}`) |
| Mesh reimport | `file.reimportMesh {path?, preserveStrokes?}` (headless, absolute path) |
| Bake info | `info`/`session.inspect` -> `textureSets[].baked {maps, resolution}` |

Colour values in `color` are LINEAR 0..1 per channel (verified: a fill of 0.82/0.18/0.14 displayed as 234/118/105 in the baseColor view; converting the wanted sRGB value to linear gave an exact match). `layer.fill.set {layer, channel:"baseColor", color:[r,g,b]}` edits an existing fill's colour. Other verified: `camera.set {yaw,pitch,distance,fov,target,ortho}`, `camera.get`, `viewport.view {mode: material|baseColor|...|map:<id>}`, `effect.set {effect, level, softness}` (an AO mask `level` 0.2 vs 0.8 did not visibly change coverage on this asset), `layer.set {geometryMask:[...]}` also works on shading layers to exclude parts, `file.save` saves the open project in place.

## Observed behaviour
- Layer and effect ids were global counters within a project (set 1 layers continued after set 0's numbers).
- A fill layer added with defaults writes every channel; disable the others explicitly.
- `effect.add.generator` with `mode` on AO/position/direction errors: "only curvature and edge wear generators have a mode and detail sizes".
- The default generator mask uses `level 0.5, softness 0.25`; curvature default `sizes` = [1,0.85,0.7,0.55,0.4,0.25,0.15].
- A baked `id` map is white when the set was imported without per-region IDs (single material, single part): do not rely on `mask.add.colorSelection`.
- Texture sets' `parts` are the FBX object names; geometry masks only know those.
- `bake.preview` only works while a bake is running; to look at maps use `viewport.nextMeshMap`.
- Reimport keeps bake data when positions and UV are unchanged (tested after splitting an FBX into objects).
- `render` uses the project camera by default; `--camera` needs a camera saved with `camera.add` (UNVERIFIED here).

## UNVERIFIED
`paint_stroke`, `tool.stroke`, decals, `material.load` (.mcmat), `export.preset`, UDIM sets, roughness/metallic/normal authoring, `effect.add.filter`, `layer.add.group`, anchor points.

## Added by the tower/gate session (verified, 0.6.1)
| Task | Command |
|---|---|
| Material layer | `material.load {path:.mcmat}` (socket/CLI), `material.link.set {layer,id,value,cook?}`, `material.link.cook {layer}`; needs `materialcraft-cli` reachable (see material-layers-and-effects.md) |
| Fill source | `layer.fill.set {layer, channel:"baseColor", image:<resource name> | color:[lin rgb] | procedural:"Clouds"/"Cells", scale, seed, contrast}`; channel `mask` is not supported |
| Fill placement | `layer.fill.projection {layer, projection:"uv"/"triplanar", scale:number or [u,v], rotation, sharpness}` |
| Resources | `resource.import {path}` (socket) -> `{name}` (a repeated file name gets prefix `2_`); `file.removeUnused` -> removed names |
| Layer ops | `layer.remove`, `layer.rename`, `layer.visible`, `layer.move {layer, above, inside}`, `layer.add.group` + `layer.move inside:true` (a folder saved as material is the route to `.tcmat`; not finished here) |
| Layout/views | `ui.layout.split` / `ui.layout.3d` via `ui_menu_invoke` (2D screenshot needs split), `viewport.view {mode:"baseColor"}`, `viewport.displayMaterial`, `camera.set {yaw,pitch,distance,target}` |
| Save/history | `file.save` (saves the open file), `edit.history` (undo names), `edit.undo` |
| Headless | `texturecraft-cli bake <proj> --resolution 2048`, `run <proj> file.reimportMesh '{"path":..}' -o <copy>`, `render ... --samples 24 --cpu` when the app holds the GPU |
Observed: `layer.add.decal` creates a layer that did not render; transparent PNGs render black; batches stop at the first error and report its index; `layer.list` returns children inside folders.

## Added by the Miniport sessions (verified, 0.6.1)
| Task | Command / fact |
|---|---|
| Save a new version of the open project | socket `command.run file.saveAs {path}`; bridge `project_save` (no path) saves the open file |
| Order layers | `layer.move {layer, above:<id>}` (a new fill added later sat above an emblem image until moved) |
| Invert / tune a mask effect | `effect.set {effect, invert:true, level, softness, blend, opacity}`; AO generator needs `invert:true` to select crevices |
| View a mesh map / go back | `viewport.view {mode:"map:ambientOcclusion"}` then `viewport.view {mode:"baseColor"}` |
| Swap an image on a fill | `resource.import {path}` (name gets a `2_` prefix if already used) then `layer.fill.set {layer, channel:"baseColor", image:<returned name>}` |
| Tile scale | `layer.fill.projection {layer, projection:"uv", scale:[u,v]}` (rope twist used [128,128]) |
| Async work | `session.inspect.pendingTiles` > 0 while material cooks / images load: wait for 0 before judging |
| Camera | `camera.set {yaw,pitch,distance,target:[x,y,z]}`, Y-up: TC (x,y,z) = Blender (x,z,-y) |
| Project from FBX | `texturecraft-cli new <fbx> <out> --resolution 2048` (no bake) then `bake <out> --resolution 2048` |
| Reimport | `texturecraft-cli run <copy> file.reimportMesh '{"path":"/abs.fbx"}' -o <new>`: layers, layer ids and bakes kept when positions/UV unchanged |

## Added by the tower/gate third session (verified, 0.6.1)
| Task | Command / fact |
|---|---|
| Select a texture set | `textureSet.select {ts: index}` (key is `ts`) |
| `layer.list` fields | list of `{id, name, visible, kind, geometryMask, channels:{baseColor:{mode, opacity}}, fill:{sources|link}}`; SD layers expose `fill.link.params[{id, value}]` |
| Image layer from a resource | `resource.import {path}` -> `{name}`; `layer.add.image {name:<resource>, projection:"uv"}`; `layer.rename`; the same resource can feed many layers |
| Edit a fill colour | `layer.fill.set {layer, channel:"baseColor", color:[lin rgb]}` |
| SD parameters seen | `Base_Color`, `Shadow`/`AO`/`GradientColor`/`GradientLightColor` (rgba), `Shadow_Power`, `AO_Power`, `Gradient_Power`, `Light_Gradient_Power`, `CurvatureOpacity`, `Curvature_Color`, `Curvature_Color_Offset`, `UseGradient`; set with `material.link.set {layer,id,value,cook:false}` then one `material.link.cook {layer}` (about 1 min per layer) |
| Generators | `dirt` and `direction` exist (`direction` = broad mask, was dropped); `curvature` with `mode:"edges"` for edge light; `ambientOcclusion` needs `invert:true` |
| Blend modes used | Normal, Multiply, Screen, Overlay, Soft light (Overlay is much stronger than Soft light for tone images) |
| Clean-up | `layer.remove`, `file.removeUnused` (returns names; also drops unreferenced images) |
| Camera | `camera.set {yaw,pitch,ortho?,distance?,target?}` + `viewport.frame`; for the tower asset yaw 90 = front, -90 = back, 45/20 = overview |
| Refused / invisible | `ui_menu_invoke file.open` shows a native dialog that automation cannot see or drive; `project_open` and `command_run project.open` refuse host paths |
| Export while the app is open | `texturecraft-cli export <saved.tcraft> <dir> --format png` (reads the saved file; about 1 min for two 2048 sets) |
