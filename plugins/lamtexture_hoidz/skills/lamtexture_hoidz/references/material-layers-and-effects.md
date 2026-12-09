# Material layers (MaterialCraft) and baseColor effects - verified on TextureCraft 0.6.1 / MaterialCraft 0.4.1

## 1. SimpleDiffuse V2 as a layer
Files: material `.../Map/TextureCraft/SimpleDiffuse_V2.mcmat` (v1-patched), graph `.../Map/MaterialCraft/SimpleDiffuse_V2.sbs`, presets json beside it. Rebuilt from the `.sbsar` (parameter names, groups, defaults and 6 presets read from its XML; the compiled graph itself cannot be read). Brush strokes and skin noise are not ported.
Per region:
1. `layer.select {layer}` (new layers go above the selection) then `material.load {path}` -> `{layer}` (socket or CLI; the bridge refuses the path).
2. `layer.rename`, `layer.set {geometryMask:[parts]}`.
3. `material.link.set {layer, id, value, cook:false}` per parameter: `Base_Color` (linear [r,g,b,1]), `Shadow`/`AO`/`Curvature_Color`/`Specular_Color`/`GradientColor`/`GradientLightColor` ([r,g,b,alpha], alpha = layer strength), floats `Shadow_Power`, `AO_Power`, `CurvatureOpacity`, `Curvature_Color_Offset`, `Gradient_Power`, `Light_Gradient_Power`, `Specular_*`, `Number_Of_Lights`.
4. `material.link.cook {layer}` once (about 1 s each at 2048). Re-cook all material layers after a rebake or reimport.
Presets: Default, Rock (stone, roof, metal), Gold, Bronze, Human Skin, Orc Skin: apply by setting the same values (`SimpleDiffuse_V2_presets.json`).

## 2. Compatibility facts (all hit in practice)
- MaterialCraft writes material `version 2`; TextureCraft reads up to 1 ("unsupported: MaterialCraft material version 2"). Fix: set `version` to 1 in `material.json`; make `source.sbs` a zip `source.mcraft` containing `package.sbs`. Script: `~/.claude/skills/materialcraft-graphs/scripts/mc_compat.py`.
- `link.cook` runs `materialcraft-cli` (env `MATERIALCRAFT_CLI` or next to the texturecraft binary) with `file.exportMaterial`, which writes v2 again: a shim script named `materialcraft-cli` next to `texturecraft-cli` runs the real CLI and patches the output (installed under `DataHDD2/ArtCraft/texturecraft_extracted/.../usr/bin/`). Redo after updating either app.
- Graph inputs are bound only by exact mesh-map ids: `ambientOcclusion`, `curvature`, `worldNormal`, `position` (also `normal`, `id`, `thickness`). SimpleDiffuse's own names (`ambient_occlusion`, `world_space_normals`) are not bound.
- `.mcmat` presets: schema unknown, not stored.

## 3. Parameter effects measured (crate/tower)
`Curvature_Color_Offset` is the strongest curvature control (+0.25 -> +0.7 mean 0.38 vs 0.60 brightness). `UseGradient`, `InvertGradient`, `Number_Of_Lights`, `UseSecondaryLight`, `UsePostProcess` all change the result (checked by sweep). Neutral metals: neutral Shadow/AO/Gradient colours.

## 4. Glass and lamps (fake glow)
Material layer with Base (255,205,55)-(255,212,70), Shadow (255,150,20) a0.3, AO (240,120,10) a0.5, `GradientLightColor` (255,245,170) a0.55, `Light_Gradient_Power` 0.7, `CurvatureOpacity` 0.2. Pale/white bases looked like paper; dark default parameters looked brown and dead. Then the spill layers (SKILL.md 6.5). Static painted light only.

## 5. Scripts for baked-in effects
`blender_island_values.py` (random value per connected island, world/UV polygons -> json), `blender_light_spill.py` (per-vertex intensity near emitter parts, facing term, radius), `raster_uv_values.py` (json -> 2048 PNG, barycentric fill with 3 px edge bleed, gain). Typical: spill radius 12 (windows) / 10 (lamp on iron), gain 2.2-3.5, colour (255,175-190,60-80), Screen layer.
