import sys,json
sys.path.insert(0,'/tmp/mpw')
import tc
from PIL import Image
D='/home/nghialt/Desktop/DataHDD1/PirateWars/Map/TextureCraft/'
COL={'beam':'#d9761c','plank':'#f09a30','rope':'#f2b52a','stone':'#46424f','stone_tan':'#d6a066',
     'roof':'#4a4553','steel':'#565b69','glow':'#ffc53a','awning':'#2a2528','flag':'#1e1c21','cream':'#f1dba8'}
def steps(col=COL):
    s=[]
    for k,h in col.items():
        s.append({'id':'layer.add.fill','params':{'name':'SD Color '+k,'color':tc.rgb(h)}})
        s.append({'id':'layer.set','params':{'geometryMask':['Miniport_'+k]}})
        for ch in ('metallic','roughness','normal','height'):
            s.append({'id':'layer.blend','params':{'channel':ch,'enabled':False}})
    return s
def montage(proj,out,views=((35,22),(215,22),(0,8),(90,10)),box=None):
    ims=[]
    for i,(y,p) in enumerate(views):
        f=f'/tmp/mpw/m{i}.png'; tc.render(proj,f,y,p,'1800x1300')
        im=Image.open(f).convert('RGB'); ims.append(im)
    return ims

COL2=dict(COL); COL2.update({'roof_grey':'#c9c2c8','roof_blue':'#8d92ba'})
IMG='miniport_detail_v1.png'
def build(img=IMG,col=COL2,extra=None):
    s=[{'id':'resource.import','params':{'path':D+'emblems/miniport/'+img}}]
    s+=steps(col)
    for nm,part in (('SD Roof Tiles','roof'),('SD Wall Bricks','stone_wall'),('SD Awning','awning')):
        pass
    s+=[{'id':'layer.add.image','params':{'name':img,'projection':'uv'}},
        {'id':'layer.set','params':{'geometryMask':['Miniport_roof','Miniport_awning']}}]
    for ch in ('metallic','roughness','normal','height'):
        s.append({'id':'layer.blend','params':{'channel':ch,'enabled':False}})
    if extra: s+=extra
    s.append({'id':'viewport.view','params':{'mode':'baseColor'}})
    return s
