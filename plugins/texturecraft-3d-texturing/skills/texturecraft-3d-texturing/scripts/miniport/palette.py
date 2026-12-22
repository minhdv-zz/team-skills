from PIL import Image
import colorsys,sys
from collections import Counter
def pal(path,box,n=14):
    im=Image.open(path).convert('RGB').crop(box)
    px=[p for p in im.getdata() if not (max(p)-min(p)<22 and 20<max(p)<120)]
    b=Counter(); 
    for r,g,bl in px:
        h,s,v=colorsys.rgb_to_hsv(r/255,g/255,bl/255); b[(int(h*24)%24,int(s*5),int(v*6))]+=1
    tot=sum(b.values()); out=[]
    groups={}
    for p in px:
        h,s,v=colorsys.rgb_to_hsv(p[0]/255,p[1]/255,p[2]/255); groups.setdefault((int(h*24)%24,int(s*5),int(v*6)),[]).append(p)
    for k,c in b.most_common(n):
        sel=groups[k]; m=[sum(p[i] for p in sel)//len(sel) for i in range(3)]
        h,s,v=colorsys.rgb_to_hsv(*[a/255 for a in m]); out.append((100*c/tot,m,h*360,s,v))
    return out
def show(t,o):
    print(t)
    for pc,m,h,s,v in o: print('  %5.1f%%  #%02x%02x%02x  h%3.0f s%.2f v%.2f'%(pc,*m,h,s,v))
if __name__=='__main__':
    show('MAINPORT',pal('/home/nghialt/Desktop/DataHDD1/PirateWars/Map/Ref/miniport/Mainport_basecolor_ref.png',(230,80,1210,1080)))
    import glob,os
    f=sorted(glob.glob('/home/nghialt/.claude/projects/-home-nghialt-Desktop-DataHDD1-Paseo/fa2a3224-e3fb-46d0-897c-c71149a19f40/tool-results/mcp-texturecraft-app-blob-*.png'),key=os.path.getmtime)[-1]
    show('MINIPORT (live view)',pal(f,(100,60,1650,1160)))
