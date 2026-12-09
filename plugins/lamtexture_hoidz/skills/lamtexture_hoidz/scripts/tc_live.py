"""Live TextureCraft client over the control socket (the MCP bridge refuses commands with host paths).
Usage:  import sys; sys.path.insert(0,'<skill>/scripts'); import tc_live as T
        a=T.App(); a.cmd('layer.list'); T.wait_tiles(a); a.save_version('.../Name_v2.tcraft')
Token: ~/.config/texturecraft/control-token (same file connect.sh/launch.sh use)."""
import socket, json, os, time

def lin(c):
    c = c / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def rgb(h):                     # '#rrggbb' -> linear [r,g,b] for fills / Base_Color
    h = h.lstrip('#'); return [round(lin(int(h[i:i+2], 16)), 5) for i in (0, 2, 4)]

class App:
    def __init__(s, port=7878):
        t = open(os.path.expanduser('~/.config/texturecraft/control-token')).read().strip()
        s.s = socket.create_connection(('127.0.0.1', port), timeout=300); s.f = s.s.makefile('rw'); s.i = 0
        s.call('auth', {'token': t})
    def call(s, m, p=None):
        s.i += 1; s.f.write(json.dumps({"id": s.i, "method": m, "params": p or {}}) + "\n"); s.f.flush()
        r = json.loads(s.f.readline())
        if not r.get('ok'): raise RuntimeError(f"{m} {p}: {r.get('error')}")
        return r.get('result')
    def cmd(s, id_, p=None): return s.call('command.run', {'id': id_, 'params': p or {}})
    def inspect(s): return s.call('session.inspect')
    def save_version(s, path, keep=10):  # ALWAYS call before editing a finished file (rule 1); prunes old versions itself so it cannot be forgotten
        s.cmd('file.saveAs', {'path': path}); cur = s.inspect()['path']
        import re
        m = re.match(r'(.*[^0-9])(\d+)\.tcraft$', os.path.basename(cur))      # <prefix><N>.tcraft, prefix = this project only
        if m and 'FINAL' not in cur:
            plan = prune_versions(os.path.dirname(cur), m.group(1), keep, current=cur, dry_run=True)
            if len(plan) > 3: print('prune_versions: %d old versions would go, NOT deleted automatically; list them to the user and call prune_versions yourself' % len(plan))
            else: print('pruned:', [os.path.basename(f) for f in prune_versions(os.path.dirname(cur), m.group(1), keep, current=cur)])
        return cur
    def set_image(s, layer, png):   # import + point a fill layer at it (name may get a '2_' prefix)
        n = s.cmd('resource.import', {'path': png})['name']
        s.cmd('layer.fill.set', {'layer': layer, 'channel': 'baseColor', 'image': n}); return n

def prune_versions(folder, prefix, keep=10, current=None, dry_run=False):
    """Keep only the `keep` (default 10) newest <prefix><N>.tcraft files (highest N), delete the older ones (user rule, SKILL 1.2 rule 1).
    Never touches `current` (the file the app has open), *FINAL*, other file types or other folders. Returns the deleted (or would-be deleted) paths."""
    import re, glob
    rx = re.compile(re.escape(prefix) + r'(\d+)\.tcraft$')
    files = sorted(((int(m.group(1)), f) for f in glob.glob(os.path.join(os.path.expanduser(folder), prefix + '*.tcraft'))
                    if (m := rx.search(os.path.basename(f)))), reverse=True)
    cur = os.path.realpath(current) if current else None
    gone = [f for n, f in files[keep:] if 'FINAL' not in f and os.path.realpath(f) != cur]
    for f in gone:
        if not dry_run: os.remove(f)
    return gone

def prune_atlases(folder, keep=10, dry_run=False):
    """Scratch folder of a job (~/Documents/TextureCraft/<job>/skill_v1): per file family (name without the version number, e.g. detail_atlas, codex_atlas)
    keep the `keep` newest PNGs by version number (a letter suffix like 54c sorts after 54) and delete older ones; delete every chk_* export folder.
    Files with a single copy (codex_hullgrain_v1.png, tone_*.png) are family members too but never exceed `keep`. Returns the deleted paths.
    Do NOT call it while a layer still has to be re-imported from an older file: images live inside the .tcraft, so the folder is only a source for new imports."""
    import re, glob, shutil
    folder = os.path.expanduser(folder); fam = {}
    for f in glob.glob(os.path.join(folder, '*.png')):
        m = re.match(r'(.+?)_v(\d+)([a-z]?)\.png$', os.path.basename(f))
        if m: fam.setdefault(m.group(1), []).append(((int(m.group(2)), m.group(3)), f))
    gone = []
    for k, v in fam.items(): gone += [f for _, f in sorted(v, reverse=True)[keep:]]
    gone += [d for d in glob.glob(os.path.join(folder, 'chk_*')) if os.path.isdir(d)]
    for f in gone:
        if not dry_run: shutil.rmtree(f) if os.path.isdir(f) else os.remove(f)
    return gone

def wait_tiles(a, timeout=240):   # material cooks and image swaps are async: judge only after pendingTiles==0
    t0 = time.time()
    while time.time() - t0 < timeout:
        if a.inspect().get('pendingTiles') == 0: return True
        time.sleep(3)
    return False

def add_sd(a, below, name, parts, base_hex, params, mcmat, prefix='', blend=None):
    """SimpleDiffuse V2 material layer above layer `below`, masked to parts, baseColor only, cooked."""
    a.cmd('layer.select', {'layer': below}); L = a.cmd('material.load', {'path': mcmat})['layer']
    a.cmd('layer.rename', {'layer': L, 'name': name})
    a.cmd('layer.set', {'layer': L, 'geometryMask': [prefix + p for p in parts]})
    for ch in ('metallic', 'roughness', 'normal', 'height'):
        try: a.cmd('layer.blend', {'layer': L, 'channel': ch, 'enabled': False})
        except Exception: pass
    if blend: a.cmd('layer.blend', {'layer': L, 'channel': 'baseColor', 'mode': blend[0], 'opacity': blend[1]})
    a.cmd('material.link.set', {'layer': L, 'id': 'Base_Color', 'value': rgb(base_hex) + [1.0], 'cook': False})
    for k, v in params.items(): a.cmd('material.link.set', {'layer': L, 'id': k, 'value': v, 'cook': False})
    a.cmd('material.link.cook', {'layer': L}); return L

# Tuned SimpleDiffuse parameter sets (Miniport, stylized, measured vs Mainport reference)
WARM = dict(Shadow=[0.42,0.085,0.012,0.60], Shadow_Power=0.9, AO=[0.46,0.10,0.015,0.62], AO_Power=0.95,
            CurvatureOpacity=0.18, Curvature_Color=rgb('#ffb060')+[1.0], Curvature_Color_Offset=-0.3,
            GradientColor=[0.55,0.22,0.10,0.55], Gradient_Power=0.5, GradientLightColor=[1.0,0.55,0.10,0.5], Light_Gradient_Power=0.6, UseGradient=1.0)
COOL = dict(Shadow=[0.14,0.10,0.34,0.60], Shadow_Power=0.9, AO=[0.16,0.12,0.38,0.62], AO_Power=0.95,
            CurvatureOpacity=0.12, Curvature_Color=rgb('#c8d0ff')+[1.0], Curvature_Color_Offset=-0.3,
            GradientColor=[0.30,0.26,0.50,0.55], Gradient_Power=0.5, UseGradient=1.0)
