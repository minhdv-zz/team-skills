# Tower + Gate case study (session 3: raising the first-pass asset to Miniport quality, v6 -> v21)

Asset: two-tower gate (texture sets `M_Tower.001` and `M_Gate.002`, 16242 triangles, split FBX `Blender/Out/Tower_split_v5.fbx`, later `_v6.fbx` after the stud fix). Start = `Tower_split_SD_v6.tcraft` (flat per-class SimpleDiffuse, neutral tuning). End = `Tower_split_SD_FINAL.tcraft` = `_v21` (all under `PirateWars/Map/TextureCraft/`). v7/v8 are discarded experiments, v12 (tone + hue layers) was a branch the user reverted from. Tags: [C] seen in app/files, [E] judgement, [U] not verified.

## What the user asked, in order (and what each meant)
1. "same quality as Miniport / colour is bạc / lacks AO, variation" -> richness = per-piece tone, crevice AO, warm/cool shadows, saturation. NOT a request to change hues.
2. "colours like the concept" -> measured region medians in the concept front view, not eyeballing.
3. "mortar too bright, bricks need variation, stone variation too separated, studs are wood, windows/lamps have no depth".
4. "brighten the studs so the gate reads as a different material" -> bolts lighter than the steel (user's call, overrides the reviewer's wish to desaturate).
5. "darker crevice (arrow)" -> mortar between bricks.
6. "run the review bot" -> Paseo "3D Art Review"; then "fix the nên sửa items"; "were the extra layers deleted?".
7. "back lại" = go back one step (reopened the previous saved version); "back lại bước đầu" = back to the original v6.

## Version log [C]
| Ver | Change | Verdict |
|---|---|---|
| v7-v9 | WARM/COOL SimpleDiffuse sets, global AO (inverted AO generator, brown, Multiply), edge light, gate variation 25 -> 80% | AO visible, still pale: median ok, darks/lights too close to flat |
| v10 | AO 90%, Key Light (direction generator, Soft light) | Key light washed everything; orange key tinted hues -> hidden |
| v11 | concept-driven base colours (roof navy, stone beige, brick, gate steel) | colours good, richness still low |
| v12 | per-block variation 55%, hue-tilt image 100% then 20%, cool AO, dirt generator | user reverted ("back lại") |
| v13 | Overlay chroma layers + per-island/per-face tone map (`scripts/tower/tone_map.py`) | richer, but chroma layers pushed purple/orange vs concept |
| v14 | chroma layers off, 3 rounds of base-colour correction against concept medians | roof/stone/gate/wood within about 10 levels |
| v15 | new brick tile (per-brick variation), brick colour correction, stone tone softened | |
| v16 | studs moved Tower_Wood -> Tower_Iron (`move_parts.py`), reimport on copy, app relaunched | triangles 16242, bakes kept |
| v17 | glow-depth image on glass + lamp (`glow_depth.py`) | windows/lanterns have a core and a deep rim |
| v18 | gate studs brighter (base #d2cfdc, CurvatureOpacity 0.1) | |
| v19 | mortar x0.14 darker, brick tint 30% | bricks separate |
| v20 | review fixes: stone hue +5deg / sat -10%, wood +6% + wood edge light, brick sigma +25% with 6 outlier bricks, flag black lift | |
| v21 | removed 5 hidden layers I had created, `file.removeUnused` | pixel diff before/after = 0 |

## Final layer stack ids (v21) [C]
Set 0 (`M_Tower.001`, top to bottom): 273 Chroma Warm (Overlay .12; brick/wood/gold) | 296 SD2 Tone Map Stone (Overlay .3) | 278 SD2 Tone Map (Overlay .7; wood/roof/iron) | 307 Wood Edge Light (Screen .10, curvature edges) | 257 Edge Light (Screen .08) | 244 AO Global (Multiply .9, colour linear [.30,.08,.02], inverted AO) | 309 Flag Black Lift (Screen 1.0, #0b0c12) | 100 emblem image | 298 SD2 Glow Depth | 232 SD2 Lamp | 229 SD2 Glass | 243 lamp spill iron | 236 light spill (wood only) | 213/210 variation | SD layers per class (74 banner, 71 flag, 68 gold, 65 iron, 62 roof, 59 wood) | 300 Brick Tint (Normal .3) | 295 Brick Color Correct (Multiply #b8b8b8) | 108 brick tile (Overlay .55) | 56 SD brick | 53 SD stone.
Set 1 (`M_Gate.002`): 275 Chroma Warm (.12) | 279 SD2 Tone Map (Overlay .7; wood + beam only, NOT iron/studs) | 259 Edge Light | 246 AO Global (.9) | 214 Gate Variation (Soft light .8) | SD layers (175 gold, 172 beam, 85 stud, 82 iron, 79 wood) | 5 Fill layer 1 (user's hidden reference, untouched).
Final SD base colours (sRGB): roof #536c90, stone #d5c2b2, wood #bb5c07, gate wood #849bb7 (COOL shading set), gate iron #4a5070, gate stud #d2cfdc (CurvatureOpacity .1).

## Concept numbers used (front view, region medians) [C]
Concept (read from `Ref/Tower_views.png`): roof (70,78,98) estimate, stone (161,137,133), wood (176,94,34), brick (94,61,58), gate steel (89,86,94). Final ours (front ortho-like view): roof (64,72,95), wood (177,98,49), gate (84,80,91), stone/brick re-measured only before the last tint changes (stone about 5-9 low, brick (85,47,35) a little dark/warm). Round 1 deltas were up to 48 levels (roof), round 3 under 15.

## Mistakes and what fixed them
- Only global layers (AO, edge light, hue overlay) = tiny visible gain. Richness came from per-island/per-face tone (tone_map.py), a tile with per-brick tones, glow depth, and concept-based colours.
- Edge light Screen 22% washed out (8-12% right); white Soft-light key light flattened; orange key tinted stone pink.
- Hue-tilt image at Soft light 100% made stones orange/purple; 20% was right. Overlay chroma 35% pushed the model to Miniport purple/orange, but the concept is LESS saturated than Miniport: check the concept before borrowing the sibling's palette.
- Gate Wood kept the WARM shading set after its base colour became steel: brown cast. Change base colour and shading set together.
- Brick: a Normal tint at 75% flattened the tile (mortar went bright, variation gone); Multiply with a high-G colour turned it olive. Fix = darker mortar in the tile + neutral grey Multiply + small Normal tint (<= 30%).
- Brick SD base colour barely mattered: the tile layer above covers it. Correct tiled regions with a layer above the tile.
- Gate bolts looked pale pink: base was already about 112 grey (a new base of similar luminance showed no change), curvature highlight peaked on tiny islands. Check the CURRENT base value before editing; for small bolts set CurvatureOpacity 0-0.1.
- Local-contrast atlas metric did not move when per-island tone layers were added: wrong metric. Compare atlas saturation / hue entropy and eyeball, plus region medians.
- `Mainport_basecolor_ref.png` is an atlas, not a render: compare exported atlases of both projects with the same script, never an atlas against a render.
- Script bug: helper `mk(name, parts, above, colour, mode, ...)` clashed with generator kwarg `mode='edges'` (TypeError, nothing half-created). Keep generator kwargs in a dict.
- Task notifications can be about a different background task than the one you think (I attributed a finished `find` to `connect.sh`). Read the task id.

## Review gate result [C]
Paseo agent in workspace "3D Art Review" (verdict: ship after small fixes). Blocker: gate steel planks blue-violet and bolts pink-violet vs the neutral dark steel of the concept (bolt brightness was the user's choice, hue is a fair point). Nên sửa items done in v20: stone pink, wood merges with brick in value, black flags, back-side brick evenness. Not done: steel hue blocker (waiting for the user), edge wear/rust, chain highlight, roof ridge amplitude. The agent's numbers were eyeballed, not measured: treat as direction.
Not verified: Unity import, in-engine light, left/right tower sides, close-up bolt texel density.
