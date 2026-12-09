#!/bin/bash
# Save the open project, export its textures with the headless CLI (works while the app is open, read-only) and print
# atlas stats. usage: export_measure.sh <out_dir> [project.tcraft]   (no project given = save + use the file the live app has open;
# with a project path the app is not needed)
# Stats per baseColor atlas: luminance P2/P50/P98, hue entropy, mean saturation, local contrast (8x8 std).
# Verified use: compare a texture set against a sibling's exported baseColor (saturation and hue entropy are meaningful;
# local contrast did NOT move when per-island tone/hue layers were added (per-island contrast is invisible to 8x8 windows),
# so do not chase it; judge such work by eye + region medians).
OUT=${1:-/tmp/tc_cmp}; PROJ=$2; LIVE=$HOME/.claude/skills/lamtexture_hoidz/scripts
CLI=${TEXTURECRAFT_CLI:-"flatpak run --command=texturecraft-cli ai.storyteller.texturecraft"}   # this machine: Flatpak (paths must be under ~/Documents)
mkdir -p "$OUT"
if [ -n "$PROJ" ]; then F="$PROJ"; else F=$(python3 -I -c "
import sys; sys.path.insert(0,'$LIVE')
import tc_live as T; a=T.App(); a.cmd('file.save'); print(a.inspect()['path'])"); fi
rm -f "$OUT"/mesh_*; timeout 280 $CLI export "$F" "$OUT" --format png >/dev/null 2>&1
python3 -I - "$OUT" <<'PY'
import sys, glob, colorsys, math, statistics as st
from PIL import Image
for f in sorted(glob.glob(sys.argv[1] + '/mesh_*_baseColor.png')):
    im = Image.open(f).convert('RGB').resize((512, 512)); px = list(im.getdata()); W = 512
    lum = [0.2126 * r + 0.7152 * g + 0.0722 * b for r, g, b in px]
    loc = [st.pstdev([lum[(by + y) * W + bx + x] for y in range(8) for x in range(8)]) for by in range(0, W, 8) for bx in range(0, W, 8)]
    H = []; S = []
    for r, g, b in px:
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if v < 0.12: continue
        H.append(int(h * 24) % 24); S.append(s)
    hb = [H.count(i) / len(H) for i in range(24)]; ent = -sum(p * math.log2(p) for p in hb if p > 0); L = sorted(lum)
    print(f.split('/')[-1], 'P2/P50/P98 %d/%d/%d localC %.1f hueEnt %.2f sat %.2f' % (L[len(L) // 50], L[len(L) // 2], L[len(L) * 98 // 100], st.mean(loc), ent, st.mean(S)))
PY
