import sys,base64,json,socket,time
sys.path.insert(0,'/home/nghialt/.claude/skills/texturecraft-3d-texturing/scripts');import tc_live as T
def shot(out='/tmp/cp_work/shot.png',wait=2.5):
    a=T.App();a.cmd('viewport.view',{'mode':'baseColor'});time.sleep(wait)
    for _ in range(2):
        r=a.call('viewport.screenshot',{'view':'3d'});time.sleep(1)
    open(out,'wb').write(base64.b64decode(r['png']));return r['width'],r['height']
if __name__=='__main__': print(shot(*(sys.argv[1:2] or [])))
