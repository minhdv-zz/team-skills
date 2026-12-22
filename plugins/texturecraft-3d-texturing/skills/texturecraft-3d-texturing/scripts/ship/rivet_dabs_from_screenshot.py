import sys,json,time
sys.path.insert(0,'/tmp/l5')
from shot2 import *
from PIL import Image
import base64,io
a.cmd('viewport.view',{'mode':'baseColor'})
size=float(sys.argv[1]); nb=int(sys.argv[2]) if len(sys.argv)>2 else 1
YAW=int(sys.argv[3]) if len(sys.argv)>3 else -90
a.cmd('camera.set',{'yaw':YAW,'pitch':0,'target':[0,1.2,0],'ortho':False}); a.cmd('camera.set',{'distance':11}); time.sleep(3)
for i in range(3): r=a.call('viewport.screenshot',{'view':'3d'}); time.sleep(1.5)
im=Image.open(io.BytesIO(base64.b64decode(r['png']))).convert('RGB'); W,H=im.size; print(W,H)
def gold(p): return p[0]>190 and 110<p[1]<190 and p[2]<90
approx=[385,560,730,940] if YAW==-90 else [W-x for x in (385,560,730,940)]
pts=[]
for bx in approx[:nb] if nb<4 else approx:
    bi=approx.index(bx)
    for y in [[706,764],[690,736,782],[718,772],[756]][bi]:
        # find gold run nearest bx
        xs=[x for x in range(bx-60,bx+60) if gold(im.getpixel((x,y)))]
        if len(xs)<12 or max(xs)-min(xs)>80: continue
        # take contiguous run containing closest to bx
        run=[xs[0]]; best=None; runs=[]
        for x in xs[1:]:
            if x==run[-1]+1: run.append(x)
            else: runs.append(run); run=[x]
        runs.append(run)
        r0=max(runs,key=len); pts.append(((r0[0]+r0[-1])//2+[0,2,-2,1,-1][len(pts)%5],y))
print(pts)
json.dump(pts,open('/tmp/l5/rivpts.json','w'))
if 'dry' in sys.argv: sys.exit()
top=a.inspect()['layers'][0]['id']
a.cmd('layer.select',{'layer':150})
L=a.cmd('layer.add.paint',{'name':'Hull band rivets'})['layer']
for ch in ('metallic','roughness','normal','height'):
    try: a.cmd('layer.blend',{'layer':L,'channel':ch,'enabled':False})
    except Exception: pass
a.cmd('layer.blend',{'layer':L,'channel':'baseColor','mode':'Overlay','opacity':1.0})
a.cmd('tool.select',{'tool':'paint'})
a.cmd('tool.brush',{'size':size,'hardness':70,'opacity':100,'flow':100,'spacing':200})
for x,y in pts:
    a.cmd('tool.material',{'channel':'baseColor','color':'#8b8b8b'}); a.cmd('tool.click',{'x':x+1,"y":y+1,'viewport':[W,H]})
    a.cmd('tool.material',{'channel':'baseColor','color':'#e0e0e0'}); a.cmd('tool.click',{'x':x,'y':y,'viewport':[W,H]})
json.dump(L,open('/tmp/l5/rivlayer.json','w'))
a.cmd('layer.select',{'layer':104,'target':'content'})
shot('rvd1',YAW,0,[0,1.2,0],11); shot('rvd2',YAW,0,[0,1.0,0.5],4)
