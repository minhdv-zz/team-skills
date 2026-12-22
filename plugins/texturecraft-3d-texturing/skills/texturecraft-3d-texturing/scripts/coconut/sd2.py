from sdlib import *
rgb=T.rgb
def mk(sh,ao,grad,light,cur='#ffd090',sa=.28,aa=.30,ga=.22,la=.30,gp=.30,lp=.5,co=.10,spec=0.0):
    return dict(Specular_Color=[1.0,0.898,0.772,spec],Shadow=sh+[sa],Shadow_Power=0.9,AO=ao+[aa],AO_Power=0.9,CurvatureOpacity=co,Curvature_Color=rgb(cur)+[1.0],Curvature_Color_Offset=-0.3,
                GradientColor=grad+[ga],Gradient_Power=gp,GradientLightColor=light+[la],Light_Gradient_Power=lp,UseGradient=1.0)
WARM2=mk([0.60,0.16,0.03],[0.55,0.14,0.03],[0.65,0.25,0.10],[1.0,0.60,0.03],cur='#ffb040',spec=0.06)

TEAL2=mk([0.0,0.30,0.40],[0.0,0.26,0.36],[0.0,0.40,0.50],[0.05,1.0,0.80],cur='#40ffe0',sa=.22,aa=.25,ga=.18,la=.22)
GREEN2=mk([0.04,0.33,0.04],[0.03,0.28,0.04],[0.10,0.42,0.03],[0.9,1.0,0.03],cur='#b0ff30',sa=.22,aa=.25,ga=.18,la=.22,co=.12)
COOL2=mk([0.55,0.32,0.55],[0.50,0.30,0.52],[0.55,0.40,0.60],[1.0,0.80,0.70],cur='#ffe8e0',sa=.22,aa=.25,ga=.18,la=.2)
STEEL2=mk([0.30,0.25,0.38],[0.28,0.24,0.36],[0.4,0.35,0.45],[1,0.95,0.9],cur='#fff0e0',sa=.2,aa=.2,ga=.15,la=.1,co=.04)
SETS2=dict(plank=WARM2,oak=WARM2,dark=WARM2,wall=WARM2,sand=WARM2,ivory=WARM2,red=WARM2,shade=WARM2,
   deep=TEAL2,tile=TEAL2,mint=TEAL2,sea=TEAL2,blue=TEAL2,leaf=GREEN2,lime=GREEN2,stone=COOL2,**{'Warm steel':STEEL2})
# sRGB start colours (concept targets)
BASE=dict(plank=(255,172,80),oak=(245,150,38),dark=(172,68,38),wall=(228,190,160),stone=(195,165,170),sand=(252,208,108),
  sea=(20,185,178),deep=(22,150,146),tile=(60,203,182),mint=(146,242,199),ivory=(254,239,207),red=(250,88,52),
  leaf=(112,178,36),lime=(160,210,45),shade=(60,28,22),blue=(40,140,180),**{'Warm steel':(165,160,172)})
def lin_of(rgb255): return [round(float(T.lin(c)),5) for c in rgb255]
