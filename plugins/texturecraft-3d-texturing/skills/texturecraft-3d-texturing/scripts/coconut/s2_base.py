import sys,json;sys.path.insert(0,'/home/nghialt/.claude/skills/texturecraft-3d-texturing/scripts');import tc_live as T
a=T.App()
d=json.load(open('/home/nghialt/Desktop/DataHDD1/Paseo/Coconut_Post/05_Texture/materials.json'))
bm=d['by_material'];M=d['materials']
order=['sea','sand','deep','tile','mint','wall','plank','oak','dark','shade','stone','ivory','red','blue','leaf','lime','Warm steel']
ids={}
a.cmd('layer.select',{'layer':1})
for k in order:
    m=M[k];c=[round(x,5) for x in m['Base Color'][:3]]
    rough=m['Roughness'];met=m['Metallic']
    L=a.cmd('layer.add.fill',{'name':'Base_'+k.replace(' ','_'),'color':c,'roughness':rough,'metallic':met})['layer']
    a.cmd('layer.set',{'layer':L,'geometryMask':bm[k]})
    for ch in ('normal','height'): a.cmd('layer.blend',{'layer':L,'channel':ch,'enabled':False})
    ids[k]=L
print(ids);json.dump(ids,open('/tmp/cp_work/ids.json','w'))
a.cmd('viewport.view',{'mode':'baseColor'})
