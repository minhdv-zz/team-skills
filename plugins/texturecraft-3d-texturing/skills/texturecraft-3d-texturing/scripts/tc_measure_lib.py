"""Helper library: measure the live TextureCraft viewport against concept colours and calibrate fills.
Import from a script run with the venv python that has numpy+pillow (system python may lack numpy):
    import sys; sys.path.insert(0, "<skill>/scripts"); from tc_measure_lib import *
Provides: cmd(id, params) (command.run), lin(srgb255) -> linear colour for layer.fill.set, shot() -> numpy image,
measure() -> per-region median vs concept (BOX/C below), box_mean(im, box).
SET UP FOR EACH PROJECT: BOX (pixel boxes on a front orthographic baseColor screenshot) and a concept_means.json
({"region":{"median":[r,g,b],"lum":L,"sat":S}}) sampled from the concept crops. The boxes in this file belong to the
gate-tower project. Camera recipe: viewport.view {mode:"baseColor"}, camera.set {yaw:90,pitch:0,ortho:true}, viewport.frame.
Calibration loop used: new_srgb = old_srgb + 0.8*(concept - measured), 3-5 iterations, then LOOK at the picture.
"""
import json, socket, base64, sys, colorsys
import numpy as np
from PIL import Image
import io
tok=open('/tmp/texturecraft-control-7878.token').read().strip()
s=socket.create_connection(("127.0.0.1",7878),timeout=120); f=s.makefile("rw")
_i=[0]
def call(m,p=None):
    _i[0]+=1; f.write(json.dumps({"id":_i[0],"method":m,"params":p or {}})+"\n"); f.flush(); r=json.loads(f.readline())
    if not r.get("ok"): raise RuntimeError(f"{m} {p}: {r}")
    return r.get("result")
call("auth",{"token":tok}) if False else None
f.write(json.dumps({"id":0,"method":"auth","params":{"token":tok}})+"\n"); f.flush(); f.readline()
def cmd(i,p=None): return call("command.run",{"id":i,"params":p or {}})
def lin(c):  # sRGB 0-255 -> linear 0-1
    c=np.array(c)/255.0
    return [round(float(x),4) for x in np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)]
def shot():
    r=call("viewport.screenshot",{"view":"3d"}); return np.asarray(Image.open(io.BytesIO(base64.b64decode(r["png"]))).convert("RGB")).astype(float)
BOX={'roof':(500,502,655,520),'wood':(487,548,507,580),'brick':(512,760,545,820),'stone_base':(467,870,520,925),
 'stone_corner':(478,650,500,820),'steel':(700,750,740,830),'gold_ball':(571,338,584,352),'lamp':(426,694,452,722),
 'banner':(555,670,600,700),'flag':(590,375,650,405),'window':(560,545,600,570)}
C=json.load(open('/tmp/concept_means.json'))
def measure(im=None, quiet=False):
    im=shot() if im is None else im; out={}
    for n,(a,b,c,e) in BOX.items():
        p=im[b:e,a:c].reshape(-1,3); p=p[p.sum(1)>150]; m=np.median(p,0); lum=0.2126*m[0]+0.7152*m[1]+0.0722*m[2]
        h,sat,v=colorsys.rgb_to_hsv(*(m/255)); cm=C[n]
        d=[round(float(x)-y) for x,y in zip(m,cm['median'])]
        out[n]=dict(cur=[round(float(x)) for x in m],d=d,dlum=100*(lum-cm['lum'])/cm['lum'],sat=sat,csat=cm['sat'])
        if not quiet: print(f"{n:13s} cur={out[n]['cur']} concept={cm['median']} diff={d} dLum={out[n]['dlum']:+.0f}% sat {sat:.2f}/{cm['sat']}")
    return out
