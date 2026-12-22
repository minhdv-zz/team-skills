import sys
from PIL import Image,ImageDraw
im=Image.open(sys.argv[1]).convert('RGB');out=sys.argv[2];step=int(sys.argv[3]);box=[int(v) for v in sys.argv[4:8]] if len(sys.argv)>7 else None
sc=float(sys.argv[8]) if len(sys.argv)>8 else 1
if box: im=im.crop(box)
else: box=[0,0,im.width,im.height]
im=im.resize((int(im.width*sc),int(im.height*sc)))
d=ImageDraw.Draw(im)
for x in range((box[0]//step+1)*step,box[2],step):
    X=(x-box[0])*sc;d.line([(X,0),(X,im.height)],fill=(255,255,255),width=1);d.text((X+2,2),str(x),fill=(255,255,0))
for y in range((box[1]//step+1)*step,box[3],step):
    Y=(y-box[1])*sc;d.line([(0,Y),(im.width,Y)],fill=(255,255,255),width=1);d.text((2,Y+2),str(y),fill=(255,255,0))
im.save(out)
