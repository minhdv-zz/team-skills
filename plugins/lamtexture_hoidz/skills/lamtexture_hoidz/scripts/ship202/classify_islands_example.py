"""Classify islands of s_0202 into TextureCraft parts. Usage: blender -b --python classify.py -- islands_w.json out_classes.json"""
import json, sys
a=sys.argv[sys.argv.index('--')+1:]
D=json.load(open(a[0]))
def sz(i): return [i['mx'][k]-i['mn'][k] for k in range(3)]
def ctr(i): return [(i['mn'][k]+i['mx'][k])/2 for k in range(3)]
cls={}
# ---------------- hull (body.003) ----------------
H=D['body.003']
WB=[((-0.72,-0.45),(1.62,1.98),(1.1,1.42)),((-0.4,-0.05),(1.15,1.30),(1.05,1.4)),((-0.42,0.02),(2.15,2.45),(1.08,1.42))]
def in_win(c): return any(b[0][0]<=c[0]<=b[0][1] and b[1][0]<=c[1]<=b[1][1] and b[2][0]<=c[2]<=b[2][1] for b in WB)
hull_wood={70,0,72,24}
deck={6,27}
panel={192,102,108,206}
metal_big={28,4,123,161,162,5,71,25,158,38,191,229,26,116,60,117,186,185,189,184,122,120,121,257}
window_ids={218,190,197,219,194,227,105,106,115,107,238,109}
for i in H:
    c=ctr(i); s=sz(i); k='ship_metal'
    if i['id'] in hull_wood: k='ship_hull'
    elif i['id'] in deck: k='ship_deck'
    elif i['id'] in panel: k='ship_panel'
    elif i['id'] in metal_big: k='ship_metal'
    elif i['id'] in window_ids: k='ship_window'
    elif i['id'] in (103,1): k='ship_metal'
    elif in_win(c) and i['area']<0.05: k='ship_window'
    else:
        # rail posts: small vertical cylinders at rail height
        if c[2]>1.50 and s[2]>0.08 and s[0]<0.12 and s[1]<0.12: k='ship_wood'
        elif i['area']>=0.02 and i['id'] not in metal_big: k='UNK'
        else: k='ship_metal'   # rivets, small bits
    cls.setdefault('body.003',{})[i['id']]=k
# ---------------- mast (base.002) ----------------
M=D['base.002']
wood={73,82,81,0,2}
gold={102,103,98,101,100,99}
metal={72,78,79,74,77,76,75,95,96,97,86,83,94,93,87,88,85,92,84,90,91,89}
rope={26,15,4,80,1}
for i in M:
    c=ctr(i); s=sz(i); k='ship_rope'
    if i['id'] in wood: k='ship_wood'
    elif i['id'] in gold: k='ship_trim'
    elif i['id'] in metal: k='ship_metal'
    elif i['id'] in rope: k='ship_rope'
    else: k='ship_rope'   # ladder rungs, deadeyes, knots
    cls.setdefault('base.002',{})[i['id']]=k
for i in D['osung201.004']: cls.setdefault('osung201.004',{})[i['id']]='ship_metal'
json.dump(cls,open(a[1],'w'))
from collections import Counter
for o,m in cls.items(): print(o,Counter(m.values()))
