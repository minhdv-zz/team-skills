# Stylized shading recipe (SimpleDiffuse -> TextureCraft layers)

Substance's SimpleDiffuse_V2 is a baseColor-only shader driven by baked AO, curvature, world normal and position. Its 51 inputs (read from the `.sbsar`) group as: Base_Color, Shadow(+Power), AO(+Power), Curvature colour/opacity/offset, Specular (colour, height, rotation, exponent, 1-2 lights), Gradient dark/light (+power), post-process (multiply/overlay), brush strokes, skin noise. TextureCraft cannot run a `.sbsar`; this recipe rebuilds the useful part as ordinary layers. Reference only: nothing of the Substance file is loaded.

## Layer stack (per texture set, all baseColor only)
Bottom to top, above the colour fills (`SD Color ...`) and below nothing:
1. `SD Gradient` fill (0.58,0.54,0.66), mask `position` generator, Multiply 12%.
2. `SD Gradient light` fill (1.0,0.60,0.004), mask `position` with `invert:true`, Screen 4%.
3. `SD Shadow` fill (0.263,0.114,0.153), mask `ambientOcclusion`, Multiply 60%.
4. `SD AO` fill (0.22,0.07,0.07), mask `ambientOcclusion`, Multiply 45%.
5. `SD Curvature` fill white, mask `curvature` with `mode:"edges"`, Screen 10%.
6. `SD Specular` fill (1.0,0.784,0.557), mask `direction`, Screen 8%.
Disable metallic, roughness, normal and height on each (`layer.blend {channel, enabled:false}`), so the layers shade colour only. `scripts/make_color_batch.py` builds all of this from a spec.
Values are the numbers that read well on the gate tower (concept: bright cartoon, warm shadows). They are starting points.

## Tuning log (what was seen)
- First pass with Screen edge light 35% and gradient Multiply 35%: whole model washed out, red roof turned pink. Lowering to edge light 10-15%, gradient 12%, specular 8% fixed it.
- The `position` generator did not behave as a clean world-height gradient on this asset (patchy at random blocks); at 4-12% opacity it only adds a subtle variation. A real top-to-bottom gradient may need another mask (UNVERIFIED).
- `ambientOcclusion` as a mask: white in cavities; Multiply darkens recesses between stones as intended.
- Shading with the colour fills hidden shows a grey, stone-like model: that is the shading layers on their own; colour comes from the fills.
- `render` and the live viewport agreed closely.

## Not reproduced
Brush strokes, skin noise, Color Multiply/Overlay post-process, second light, per-light height/rotation/exponent controls. Candidates to test (UNVERIFIED): `mask.smart.apply` (grunge, edges_soft, sun_faded, dirt_streaks...), procedural fills (23), `effect.add.filter` (blur, hsl, gradientMap, posterize), `material.apply` for 21 smart materials.

## Neutral materials
Steel and planks must not inherit reddish shadow/AO. For a grey material use neutral or cool colours for its own shadow/AO layers (restrict them with `geometryMask`), otherwise the material reads pink/violet next to the concept. (Learned in Painter; same mechanism here since the shadow layers are tinted.) Not tested in TextureCraft: restrict the shading layers per part or add per-material shadow layers.

## Rotating or animated parts
Do not put gradient, shadow, AO or specular layers on parts that rotate in the engine; give them a flat fill and exclude them with a geometry mask (`geometryMask` is an include list: build the list from the other parts). UNVERIFIED in TextureCraft.

## Update
Production route is the SimpleDiffuse V2 material layer (SKILL.md 6.1, `material-layers-and-effects.md`); the stacked layers above were removed from the tower once the material layers covered every part (verified invisible by render diff).
