import sys;sys.path.insert(0,'/tmp/mpw')
import tc,paint,mont
ALL=['awning','beam','cream','plank','roof','roof_blue','roof_grey','rope','steel','stone','stone_tan','wall']
COOL=['roof','roof_blue','roof_grey','stone','steel','wall']
MASK=['Miniport_'+k for k in ALL if k not in COOL]
CMASK=['Miniport_'+k for k in COOL]
col=dict(paint.COL2); col.update({'wall':'#464459','roof':'#58526a','stone':'#48465b','steel':'#5b6174','plank':'#ee8f27','cream':'#f8e8bc'})
def shade(ao=0.35,edge=0.10,grad=0.05,light=0.05):
    s=[]
    def layer(name,color,bmode,op,gen,mask=None,**kw):
        s.append({'id':'layer.add.fill','params':{'name':name,'color':color}})
        s.append({'id':'layer.set','params':{'geometryMask':mask or MASK}})
        for ch in ('metallic','roughness','normal','height'):
            s.append({'id':'layer.blend','params':{'channel':ch,'enabled':False}})
        s.append({'id':'layer.blend','params':{'channel':'baseColor','mode':bmode,'opacity':op}})
        s.append({'id':'effect.add.generator','params':dict(generator=gen,**kw)})
    layer('SD AO',[0.30,0.08,0.02],'Multiply',ao,'ambientOcclusion')
    layer('SD Gradient Dark',[0.58,0.54,0.66],'Multiply',grad,'position')
    layer('SD Gradient Light',[1.0,0.6,0.004],'Screen',light,'position',invert=True)
    layer('SD Edge Light',[1.0,0.72,0.30],'Screen',edge,'curvature',mode='edges')
    layer('SD AO Cool',[0.30,0.26,0.42],'Multiply',0.40,'ambientOcclusion',CMASK)
    layer('SD Gradient Cool',[0.62,0.58,0.74],'Multiply',0.05,'position',CMASK)
    layer('SD Edge Cool',[0.80,0.82,1.0],'Screen',0.14,'curvature',CMASK,mode='edges')
    return s
def build(img='miniport_detail_v3.png',extra=(),sh=True,**k):
    s=[{'id':'resource.import','params':{'path':paint.D+'emblems/miniport/'+img}}]
    s+=paint.steps(col)
    s+=[{'id':'layer.add.image','params':{'name':img,'projection':'uv'}},
        {'id':'layer.set','params':{'geometryMask':['Miniport_roof','Miniport_awning','Miniport_wall','Miniport_flag']}}]
    for ch in ('metallic','roughness','normal','height'):
        s.append({'id':'layer.blend','params':{'channel':ch,'enabled':False}})
    s+=list(extra)
    if sh: s+=shade(**k)
    s.append({'id':'viewport.view','params':{'mode':'baseColor'}})
    return s
def go(out,views=((35,22),(215,22),(0,8),(90,10)),src='Miniport_v4.tcraft',**k):
    r=tc.batch(build(**k),paint.D+src,out)
    if 'failed": null' not in r: print(r[-800:])
    fs=[]
    for i,(y,p) in enumerate(views):
        f=f'/tmp/mpw/m{i}.png'; tc.render(out,f,y,p,'1800x1300'); fs.append(f)
    mont.mont(fs,out.replace('.tcraft','_m.png'))
if __name__=='__main__': go('/tmp/mpw/p4.tcraft')
