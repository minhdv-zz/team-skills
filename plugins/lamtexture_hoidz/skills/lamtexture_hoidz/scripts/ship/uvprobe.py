"""Which UV pixel (and which piece) is a given screen pixel? Live app, socket. Encodes atlas coordinates into colour:
every image layer you name gets an atlas whose pixel (x,y) = (x//8, y//8, 128); all layers listed in --hide are hidden; a screenshot is taken; screen
pixels are decoded back to atlas (x,y) and looked up in piece_labels.png (uv_piece_labels.py). Everything is restored afterwards.
  uv run --with pillow --with numpy python uvprobe.py --cam '{"yaw":57.4,"pitch":20,"distance":3,"target":[0,2.1,0],"ortho":true}' \
      --pts '[[545,200],[575,200]]' --image-layers 8,53 --hide 70,51,49,48,22,54 --labels piece_labels.png --work ~/Documents/TextureCraft/<job>/skill_v1
Use it to learn: which piece to edit for what the user points at, which atlas row = which height (decode a vertical line of screen pixels).
Screen pixel (x,y) in the shot = the same pixel as in viewport_screenshot (take both at the same camera and window size)."""
import sys, os, json, io, base64, time, argparse
sys.path.insert(0, os.path.expanduser('~/.claude-api/skills/lamtexture_hoidz/scripts'))
import tc_live as T
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('--cam', required=True); ap.add_argument('--pts', required=True)
ap.add_argument('--image-layers', default=''); ap.add_argument('--hide', default=''); ap.add_argument('--labels', required=True); ap.add_argument('--work', required=True)
o = ap.parse_args(); a = T.App(); N = 2048
X, Y = np.meshgrid(np.arange(N), np.arange(N)); p = os.path.join(os.path.expanduser(o.work), 'tmp_uv.png')
Image.fromarray(np.stack([X // 8, Y // 8, np.full_like(X, 128)], -1).astype(np.uint8)).save(p)
name = a.cmd('resource.import', {'path': p})['name']                      # ALWAYS use the returned name
layers = {l['id']: l for l in a.cmd('layer.list')}
imgl = [int(x) for x in o.image_layers.split(',') if x]; hide = [int(x) for x in o.hide.split(',') if x]
cur = {L: layers[L]['fill']['sources']['baseColor']['image'] for L in imgl}
vis = {L: layers[L]['visible'] for L in hide}
try:
    for L in hide: a.cmd('layer.visible', {'layer': L, 'visible': False})
    for L in imgl: a.cmd('layer.fill.set', {'layer': L, 'channel': 'baseColor', 'image': name})
    time.sleep(3); a.cmd('camera.set', json.loads(o.cam)); T.wait_tiles(a); a.call('viewport.screenshot', {'view': '3d'})
    r = a.call('viewport.screenshot', {'view': '3d'}); im = np.array(Image.open(io.BytesIO(base64.b64decode(r['png']))).convert('RGB')).astype(int)
finally:
    for L in imgl: a.cmd('layer.fill.set', {'layer': L, 'channel': 'baseColor', 'image': cur[L]})
    for L in hide: a.cmd('layer.visible', {'layer': L, 'visible': vis[L]})                # restore the user's visibility, not "True"
    os.remove(p)
lab = np.array(Image.open(o.labels).convert('RGB')).astype(int); pid = lab[..., 0] + 256 * lab[..., 1]
for x, y in json.loads(o.pts):
    r_ = im[y, x]; ax, ay = min(r_[0] * 8 + 4, N - 1), min(r_[1] * 8 + 4, N - 1)
    print((x, y), tuple(int(v) for v in r_), '-> atlas', (int(ax), int(ay)), 'piece', int(pid[ay, ax]))
