import json,subprocess,sys,os
CLI='/home/nghialt/Desktop/DataHDD2/ArtCraft/texturecraft_extracted/squashfs-root/usr/bin/texturecraft-cli'
def run(*a,**k):
    r=subprocess.run([CLI,*a],capture_output=True,text=True,cwd='/tmp',**k)
    return r.stdout+r.stderr
def batch(steps,open_,save=None):
    p={'open':open_,'steps':steps}
    if save:p['save']=save
    import tempfile; f=tempfile.mktemp(suffix='.json',dir='/tmp/mpw'); json.dump(p,open(f,'w'))
    o=run('batch',f); os.remove(f); return o
def render(proj,out,yaw,pitch,size='1400x1000'):
    return run('render',proj,out,'--size',size,'--yaw',str(yaw),'--pitch',str(pitch))
def lin(c):
    c=c/255
    return c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4
def rgb(h):
    h=h.lstrip('#'); return [round(lin(int(h[i:i+2],16)),5) for i in (0,2,4)]
