from sd2 import *
a=T.App();sd=json.load(open('sd_ids.json'))
base=json.load(open('base_now.json')) if len(sys.argv)>1 else BASE
only=sys.argv[2:] if len(sys.argv)>2 else None
for k,L in sd.items():
    if only and k not in only: continue
    t=time.time()
    for kk,v in SETS2[k].items(): a.cmd('material.link.set',{'layer':L,'id':kk,'value':v,'cook':False})
    a.cmd('material.link.set',{'layer':L,'id':'Base_Color','value':lin_of(base[k])+[1.0],'cook':False})
    a.cmd('material.link.cook',{'layer':L});print(k,round(time.time()-t,1),flush=True)
json.dump(base,open('base_cur.json','w'));print('DONE',flush=True)
