# What was ported from substance-3d-texturing

Source: `Paseo_Skill/.claude/skills/substance-3d-texturing/` (latest edit 2026-11-11). Read: SKILL.md, concept-matching-multiregion, region-masks-and-uv, stylized-material-and-highlight, qa-and-troubleshooting, plank-variation-and-versioning.

## Kept (as principles)
| Substance skill | Here |
|---|---|
| Priority: user spec > concept > skill defaults | same (SKILL.md top) |
| Back up before bulk changes; non-destructive named layers | new file name + backup; named `SD ...` layers |
| Never claim what you did not look at; "done needs numbers" | SKILL.md section 0.5 and 6 |
| Concept = hue/value reference, not placement map | section 0.9 |
| Do not change mesh/UV for a texture request | section 0.7 (except an explicit split that keeps UV) |
| Region masks from geometry because the app cannot select faces inside a mesh | split into parts + geometry masks (different mechanism) |
| Layers by function, one fill per material | section 4 |
| Neutral materials need neutral shading colours | `stylized-recipe.md` |
| Rotating parts: flat colour | `stylized-recipe.md` (UNVERIFIED here) |
| Review loop at several angles; checklist; failure patterns | `qa-and-troubleshooting.md` |
| SimpleDiffuse look (shadow, AO, curvature, specular, gradients) | rebuilt as stacked layers with generator masks |

## Replaced
| Painter | TextureCraft |
|---|---|
| Painter MCP / Python `substance_painter`, `set_source` | `texturecraft-cli`, `command.run`, MCP bridge, raw socket |
| `.spp`, `save_as_copy`, `SP_MCP_*_ROOTS` guards | `.tcraft`, new file copies, `--read-root/--write-root` |
| Geometry mask by mesh name | `layer.set {geometryMask: [parts]}` (same idea) |
| Bitmap ID masks rasterised from UV (4x supersample) | not needed when the mesh is split into parts; rasterised masks remain an option (UNVERIFIED here) |
| `reload_modified_resources_async` quirks, `_v2` file naming for masks | not applicable (no image masks used) |
| Painter highlight map via Blender + Screen fill | a `direction` generator mask on a Screen fill (simpler, lower fidelity) |
| `substance_painter.export` presets | `texturecraft-cli export` (UNVERIFIED) |
| Web/glTF export track B | not ported (`web-export-patterns.md` is Painter-specific) |

## Dropped
Painter-only quirks (Ctrl+S hang, viewport capture by window, `get_material_source` limits), per-plank variation masks and gem facet shading scripts (they depend on UV rasterisation and Painter fills; the same goals can be met with part masks, see Limits in SKILL.md), project-specific colour values from the chest/skull/gate projects (only the tower values appear, flagged as starting points).

## New in this skill (learned with TextureCraft)
- Do not overwrite a project the user has open; the app holds it in memory.
- "Reference only" means do not use the image at all.
- Generators cannot segment materials; split the mesh by islands, keep UV/material, reimport with CLI, bakes survive.
- Access path matrix (live app, socket, CLI, MCP) and which operations each refuses.
