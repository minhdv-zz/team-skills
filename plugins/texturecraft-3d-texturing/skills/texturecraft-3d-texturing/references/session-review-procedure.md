# Session review and skill learning (run after EVERY session that used this skill)

Trigger: the user ends a session ("kết thúc", "xong", "compact") in which `texturecraft-3d-texturing` was used. Run it without being asked again, in the same session. Chain: READ SESSION -> SELF-CRITIQUE -> ANALYZE -> LEARN -> UPDATE SKILL -> VALIDATE -> REPORT. Do not stop at analysis or a plan. User's wording of this task is kept below in condensed form.

## 1. Scope and safety
- Update ONLY this skill (source: `/home/nghialt/Desktop/DataHDD1/Paseo_Skill/.claude/skills/texturecraft-3d-texturing/`, `~/.claude/skills/...` is a symlink). No new skill, no copy, no rewrite, no other skill (`blender-modeling`, `blender-uv-texturing` are not duplicated here), no model/texture/project edits, no keys/tokens.
- Back up first: `tar -h -czf ~/.claude/skill-backups/texturecraft-3d-texturing_<date>.tgz -C ~/.claude/skills texturecraft-3d-texturing`.
- Read all of SKILL.md, references and scripts before editing; compare new knowledge with old; keep old knowledge unless proven wrong; no duplicates; keep SKILL.md short (long text, scripts, case studies go to `references/` or `scripts/`).
- If the whole history is not readable (context compaction), say which part was read.

## 2. What to review (only what really appeared in the session)
Technical: import/UV/material/texture sets, layers, fills, masks, projection, generators, SD material layers, bake, channels, resolution, export, reimport keeping textures, Blender->TextureCraft->Unity, CLI/MCP/scripts, tool limits found.
Art: concept/reference analysis, stylized hand-painted look, palette and colour blocking, base/highlight/shadow/AO, edge highlight, material separation (metal, wood, stone, cloth...), contrast/saturation/value, detail size and density, depth by colour not PBR, consistency with the project style, readability on mobile.
Feedback: every correction the user had to repeat; what was misunderstood; what failed; what worked; what the user accepted; which requests become defaults. Asset-specific feedback does NOT become a rule for all assets.

## 3. Record format per important problem
Problem / Root cause / Failed approach / Solution / Result / Lesson learned / Prevention / Validation. Understand why a failed method failed, not only the winning one.

## 4. Errors to check for (add only if they truly happened)
Texture not close to concept; wrong palette; highlight too white/strong; shadow too black; AO too heavy; materials not distinct; too realistic; too much noise; inconsistent edge light; seams/stretching; layers/masks acting wrong; one area edit changing others; lost finished texture; wrong export channel/resolution/colour space; action done but not verified; "done" reported while the image was not right.

## 5. Process stages (keep the verified existing flow if it is better)
Reference analysis -> asset inspection (mesh, UV, materials, sets) -> texturing plan (layers, masks) -> base colour blocking -> material definition -> hand-painted shading -> refinement (keep accepted areas) -> visual QC from several views vs the reference -> export and validation.

## 6. Confidence labels (use in the skill text)
Verified (done and checked) / Observed (seen, not fully checked) / Unverified (hypothesis, test first) / Rejected (found unsuitable). Evidence order: real results and tool logs > user feedback > docs > agent opinion. A tool "success" message is not proof the texture is right.

## 7. After editing
Validate SKILL.md structure and front matter; script syntax (`python3 -c "import ast..."`); no duplicate or contradicting rules; nothing old lost (diff against the backup); new lessons are integrated into the rules/workflow, not only appended as notes; Paseo still lists the skill (symlink target exists).

## 8. Report (short)
New lessons; important feedback kept; mistakes to avoid; confirmed methods; style rules added; process improvements; unverified items; files edited; skill path; backup path; validation result.

---
# Level_4 pirate ship session (2026-12-08): lessons in the 8-field format
| # | Problem | Root cause | Failed | Solution | Result | Lesson / Prevention | Validation | Label |
|---|---|---|---|---|---|---|---|---|
| 1 | User re-exported the mesh 4 times; reimport broke layers | parts merged back, mirror copies as new objects, a material removed, one rope moved | reimport straight into the open scene (done by the user by mistake) | `scripts/ship/match_faces.py` mapping by face centroid, re-split, add mirror parts to masks, reimport on a copy, rebake; project.json edit to drop a set | worked each time, user accepted | never reimport blind: diff old vs new first; copy; report a moved part instead of fixing it | `info`: triangles, parts, bake maps, layers; screenshot | Verified |
| 2 | Plank seam doubled at the mirror centre line (user twice) | stacked mirrored UV, tile seam on the axis | moving the seam exactly onto the axis | put the axis in a plank centre (offset 0.0208 deck, 0.0297 quarterdeck) | accepted | check the centre line from above after any tiling change | top ortho screenshot | Verified |
| 3 | "Curvature too strong" then "still a bright stripe" on poles | the stripe was Specular_Color, not curvature; gradient light also lifted the mast | guessed curvature, then gradient (3 rounds) | toggle each SD parameter alone, one cook each; specular alpha 0 | accepted | diagnose by isolating parameters, not guessing | close screenshot of the pole | Verified |
| 4 | Baked Lighting made everything darker/white | Multiply blend; defaults ambient .4 light .8 | Multiply 100% | Overlay 60%, ambient .5 light .8 occlusion .8, emissive parts masked | accepted | Multiply darkens only; look at the effect on the whole ship | overview + side | Verified |
| 5 | Plank variation "too strong and too different" | procedural Cells gave nothing, then a 0-1 image at 7% was too wide | Cells fill; wide range image | narrow-range band image 0.4-0.65 at 5% | accepted | start subtle (<=5%), keep mean colour, re-measure the median | hull median 47,29,23 vs concept 52,31,24 | Verified |
| 6 | Rivet removal repeated 8 times; two "done" were wrong | part-level mask removes all rivets of a part; guessed which part | removing whole parts; guessing | print rivet world positions, drop by position, isolate part masks to identify, verify by screenshot | accepted | never say "removed" before seeing it gone; ask nothing, test by isolating | zoom screenshot x2 | Verified |
| 7 | Colours drifted after SD | SD shading darkens/blues | none | raise Base_Color per class, re-measure | within ~15 levels | re-measure after every cook | region medians vs concept | Verified |
| 8 | Reviewer flagged "black dots" | they are plank nails in the tile | would have removed them | checked close-up, left | n/a | check a reviewer item at close range before changing | close screenshot | Observed |
| 9 | Specular/lighting look in the game engine, Unity import | not done | - | - | - | still unverified: Baked Lighting Overlay vs dynamic lights | - | Unverified |
| 10 | Procedural Cells fill for per-plank tone | gives uniform result in UV space here | tried | use an image aligned to the tile | - | do not use Cells for plank variation | screenshot | Rejected |
