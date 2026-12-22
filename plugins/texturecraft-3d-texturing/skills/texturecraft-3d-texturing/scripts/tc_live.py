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
    def save_version(s, path):  # ALWAYS call before editing a finished file (rule 1)
        s.cmd('file.saveAs', {'path': path}); return s.inspect()['path']
    def set_image(s, layer, png):   # import + point a fill layer at it (name may get a '2_' prefix)
        n = s.cmd('resource.import', {'path': png})['name']
        s.cmd('layer.fill.set', {'layer': layer, 'channel': 'baseColor', 'image': n}); return n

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
