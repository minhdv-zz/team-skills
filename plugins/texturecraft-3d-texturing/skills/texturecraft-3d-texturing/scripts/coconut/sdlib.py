import sys,json,time;sys.path.insert(0,'/home/nghialt/.claude/skills/texturecraft-3d-texturing/scripts');import tc_live as T
MC='/home/nghialt/Desktop/DataHDD1/PirateWars/Map/TextureCraft/SimpleDiffuse_V2_tc073.mcmat'
D=json.load(open('/home/nghialt/Desktop/DataHDD1/Paseo/Coconut_Post/05_Texture/materials.json'))
rgb=T.rgb
WARM=dict(T.WARM)
TEAL=dict(Shadow=[0.02,0.13,0.26,0.55],Shadow_Power=0.9,AO=[0.02,0.12,0.24,0.55],AO_Power=0.9,CurvatureOpacity=0.12,
  Curvature_Color=rgb('#d8fff0')+[1.0],Curvature_Color_Offset=-0.3,GradientColor=[0.02,0.25,0.35,0.45],Gradient_Power=0.45,
  GradientLightColor=[0.9,1.0,0.8,0.35],Light_Gradient_Power=0.5,UseGradient=1.0)
GREEN=dict(Shadow=[0.03,0.20,0.14,0.55],Shadow_Power=0.9,AO=[0.03,0.18,0.12,0.55],AO_Power=0.9,CurvatureOpacity=0.15,
  Curvature_Color=rgb('#e8ff70')+[1.0],Curvature_Color_Offset=-0.3,GradientColor=[0.10,0.30,0.12,0.45],Gradient_Power=0.45,
  GradientLightColor=[1.0,0.95,0.2,0.40],Light_Gradient_Power=0.5,UseGradient=1.0)
COOL=dict(T.COOL)
STEEL=dict(Shadow=[0.18,0.12,0.22,0.5],Shadow_Power=0.9,AO=[0.18,0.12,0.22,0.5],AO_Power=0.9,CurvatureOpacity=0.05,
  Curvature_Color=rgb('#fff0e0')+[1.0],Curvature_Color_Offset=-0.3,GradientColor=[0.3,0.25,0.35,0.4],Gradient_Power=0.4,Light_Gradient_Power=0.0,UseGradient=1.0)
SETS=dict(plank=WARM,oak=WARM,dark=WARM,wall=WARM,sand=WARM,ivory=WARM,red=WARM,shade=WARM,
          deep=TEAL,tile=TEAL,mint=TEAL,sea=TEAL,blue=TEAL,leaf=GREEN,lime=GREEN,stone=COOL,**{'Warm steel':STEEL})
def add_sd(a,ids,k,base_lin=None,params=None):
    a.cmd('layer.select',{'layer':ids[k]})
    L=a.cmd('material.load',{'path':MC})['layer']
    a.cmd('layer.rename',{'layer':L,'name':'SD_'+k.replace(' ','_')})
    a.cmd('layer.set',{'layer':L,'geometryMask':D['by_material'][k]})
    for ch in ('metallic','roughness','normal','height'): a.cmd('layer.blend',{'layer':L,'channel':ch,'enabled':False})
    base=(base_lin or [round(x,5) for x in D['materials'][k]['Base Color'][:3]])+[1.0]
    a.cmd('material.link.set',{'layer':L,'id':'Base_Color','value':base,'cook':False})
    for kk,v in (params or SETS[k]).items(): a.cmd('material.link.set',{'layer':L,'id':kk,'value':v,'cook':False})
    a.cmd('material.link.cook',{'layer':L}); return L
