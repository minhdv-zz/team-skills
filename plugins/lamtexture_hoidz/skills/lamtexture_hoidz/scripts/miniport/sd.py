import socket,json,os,sys
sys.path.insert(0,'/tmp/mpw')
import tc
MCMAT='/home/nghialt/Desktop/DataHDD1/PirateWars/Map/TextureCraft/SimpleDiffuse_V2.mcmat'
class App:
    def __init__(s):
        t=open(os.path.expanduser('~/.config/texturecraft/control-token')).read().strip()
        s.s=socket.create_connection(('127.0.0.1',7878),timeout=180); s.f=s.s.makefile('rw'); s.i=0
        s.call('auth',{'token':t})
    def call(s,m,p=None):
        s.i+=1; s.f.write(json.dumps({"id":s.i,"method":m,"params":p or {}})+"\n"); s.f.flush(); r=json.loads(s.f.readline())
        if not r.get('ok'): raise RuntimeError(f"{m} {p}: {r.get('error')}")
        return r.get('result')
    def cmd(s,id_,p=None): return s.call('command.run',{'id':id_,'params':p or {}})
WARM=dict(Shadow=[0.30,0.08,0.02,0.45],Shadow_Power=0.8,AO=[0.28,0.07,0.02,0.45],AO_Power=0.8,CurvatureOpacity=0.10,Curvature_Color=[1.0,0.78,0.40,1.0],Curvature_Color_Offset=-0.4,Specular_Color=[1.0,0.78,0.56,0.08],GradientColor=[0.58,0.54,0.66,0.5],Gradient_Power=0.55,GradientLightColor=[1.0,0.6,0.004,0.4],Light_Gradient_Power=0.5,UseGradient=1.0)
COOL=dict(Shadow=[0.25,0.22,0.36,0.5],Shadow_Power=0.8,AO=[0.24,0.22,0.36,0.5],AO_Power=0.8,CurvatureOpacity=0.12,Curvature_Color=[0.80,0.82,1.0,1.0],Curvature_Color_Offset=-0.4,Specular_Color=[0.9,0.9,1.0,0.06],GradientColor=[0.58,0.54,0.66,0.5],Gradient_Power=0.55,GradientLightColor=[0.7,0.7,0.95,0.2],Light_Gradient_Power=0.4,UseGradient=1.0)
def add_sd(app,below,name,parts,hexcol,params,blend=None):
    app.cmd('layer.select',{'layer':below})
    r=app.cmd('material.load',{'path':MCMAT}); L=r['layer']
    app.cmd('layer.rename',{'layer':L,'name':name})
    app.cmd('layer.set',{'layer':L,'geometryMask':['Miniport_'+p for p in parts]})
    for ch in ('metallic','roughness','normal','height'):
        try: app.cmd('layer.blend',{'layer':L,'channel':ch,'enabled':False})
        except Exception as e: pass
    if blend: app.cmd('layer.blend',{'layer':L,'channel':'baseColor','mode':blend[0],'opacity':blend[1]})
    bc=tc.rgb(hexcol)+[1.0]
    app.cmd('material.link.set',{'layer':L,'id':'Base_Color','value':bc,'cook':False})
    for k,v in params.items(): app.cmd('material.link.set',{'layer':L,'id':k,'value':v,'cook':False})
    app.cmd('material.link.cook',{'layer':L})
    return L
