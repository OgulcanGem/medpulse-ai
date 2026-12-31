"""Dijital ikiz: mobilyalı hastane kesitleri. Oda yerleşimi shared/config.json içindeki "plans" bölümünden gelir.
Kullanım: python blender/hospital_twin.py [universite|sehir|ilce] [--hizli]"""
import sys,os,json,random; sys.path.insert(0,os.path.dirname(__file__))
from common import *
FAST='--hizli' in sys.argv; ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); OUT=os.path.join(ROOT,'frontend/public/models')
PLAN=next((a for a in sys.argv[1:] if a in('universite','sehir','ilce')),'universite'); cfg=json.load(open(os.path.join(ROOT,'shared/config.json'),encoding='utf8')); pl=cfg['plans'][PLAN]; HALF=pl['half']; random.seed(7); reset()
light('#ffffff',.62,1.75,(38,0,-35),14)
W,TOP,FL,COR,DK,TEAL,MINT,WOOD,RED='#fbfdfc','#0f5d57','#f3f7f5','#dcebe6','#12403d','#17877d','#9fdccf','#e6c79c','#e5383b'
if PLAN=='sehir': TOP,TEAL,MINT,COR,DK='#1c4f86','#2b6cb0','#a9cdf0','#dde8f3','#143654'
if PLAN=='ilce': TOP,TEAL,MINT,COR,DK='#8a4526','#c0673a','#f3cfae','#f1e6da','#4a2a1b'
WH=1.25; T=.14
def wall(k,x0,y0,x1,y1):
    w,d=max(abs(x1-x0),T)+(T if y0==y1 else 0),max(abs(y1-y0),T)+(T if x0==x1 else 0)
    k.box((x0+x1)/2,(y0+y1)/2,0,w,d,WH,W); k.box((x0+x1)/2,(y0+y1)/2,WH,w+.02,d+.02,.05,TOP)
def chair(k,x,y,dirn=1,c=TEAL):
    k.box(x,y,.2,.34,.34,.07,c); k.box(x,y+.16*dirn,.24,.34,.05,.32,c); k.box(x,y,0,.05,.3,.2,DK)
def bed(k,x,y,s=1,c=MINT):
    k.box(x,y,.18,.62,1.35,.16,W,bevel=.03); k.box(x,y-.12*s,.34,.6,.95,.07,c,bevel=.02); k.box(x,y+.5*s,.34,.42,.26,.1,'#ffffff',bevel=.03); k.box(x,y+.7*s,.1,.62,.06,.5,TEAL)
    for sx in(-.24,.24):
        for sy in(-.5,.5):k.box(x+sx,y+sy,0,.05,.05,.18,DK)
def desk(k,x,y,w=1.1,s=1):
    k.box(x,y,.42,w,.5,.06,WOOD); k.box(x-w/2+.05,y,0,.06,.46,.42,W); k.box(x+w/2-.05,y,0,.06,.46,.42,W); k.box(x,y+.08*s,.48,.36,.04,.26,DK); k.box(x,y+.5*s,.22,.32,.32,.06,DK)
def plant(k,x,y): k.cyl(x,y,0,.14,.18,.28,WOOD,10); k.ball(x,y,.5,.26,'#2f9e74',1,(1,1,1.2))
def curtain(k,x,y0,y1): k.box(x,(y0+y1)/2,.15,.04,abs(y1-y0),.8,MINT)
def zones(r):
    """koridora yakın %42 bekleme, uzak %58 işlem alanı; side: koridor yönü"""
    x0,y0,x1,y1=r; return (1,y0,y1) if y0>0 else (-1,y1,y0)
def furnish(k,key,r):
    x0,y0,x1,y1=r; up=y0>0; c0=y0 if up else y1; s=1 if up else -1; w=x1-x0; far=c0+s*6
    n=int((w-1.6)/.46); door=(x0+x1)/2
    if key not in('servis','ybu','ameliyathane'):
        for row,off in ((0,.95),(1,1.75)):
            for i in range(n):
                x=x0+.8+i*.46
                if abs(x-door)<.75 or i%7==6: continue
                chair(k,x,c0+s*off,-s if row==0 else s,TEAL if row else '#2aa79a')
        plant(k,x0+.4,c0+s*.45); plant(k,x1-.4,c0+s*.45)
    ty=far-s*1.0
    if key=='acil':
        m=int((w-.9)/1.45)
        for i in range(m):
            x=x0+.95+i*(w-1.9)/(m-1); bed(k,x,ty,s); 
            if i<m-1: curtain(k,x+(w-1.9)/(m-1)/2,far-s*.1,far-s*1.8)
        k.box((x0+x1)/2,c0+s*3.15,0,3.4,.6,.6,W,bevel=.05); k.box((x0+x1)/2,c0+s*3.15,.6,3.5,.7,.06,RED); 
    elif key=='kayit':
        k.box((x0+x1)/2,c0+s*3.6,0,w-1.6,.6,.6,W,bevel=.04); k.box((x0+x1)/2,c0+s*3.6,.6,w-1.5,.7,.06,TEAL)
        for i in range(5): x=x0+1.3+i*(w-2.6)/4; k.box(x,c0+s*3.7,.66,.34,.04,.25,DK); k.box(x,c0+s*4.3,.22,.32,.32,.06,DK)
    elif key=='radyoloji':
        k.cyl(x0+2.6,ty+.2*-s,.75,.85,.85,.7,W,28,rot=Matrix.Rotation(math.pi/2,4,'X')); k.cyl(x0+2.6,ty-.02-.2*s,.75,.42,.42,.76,DK,24,rot=Matrix.Rotation(math.pi/2,4,'X')); k.box(x0+2.6,ty-s*1.1,.35,.5,1.9,.1,MINT)
        if w>=10: k.box(x0+6,ty,.4,.7,1.6,.1,MINT); k.box(x0+6,ty,0,.3,.5,.4,W); k.box(x0+6,ty+s*.6,0,.12,.12,1.5,W); k.box(x0+6,ty+s*.2,1.35,.4,.8,.14,W); wall(k,x0+4.4,far-s*.1,x0+4.4,c0+s*2.6)
        for i in range(2): desk(k,x1-3.2+i*1.7,ty,1.3,s); 
        wall(k,x1-4.3,far-s*.1,x1-4.3,c0+s*2.6)
    elif key=='eczane':
        k.box((x0+x1)/2,c0+s*3.0,0,w-1.4,.5,.6,W,bevel=.04); k.box((x0+x1)/2,c0+s*3.0,.6,w-1.3,.6,.06,TEAL)
        for row in range(2):
            y=c0+s*(4.1+row*1.1); k.box((x0+x1)/2,y,0,w-1.6,.3,1.0,W)
            for i in range(int((w-1.8)/.3)):
                for z in(.12,.45,.78): k.box(x0+1+i*.3,y-s*.16,z,.2,.05,.2,random.choice([TEAL,MINT,RED,'#f4b942','#ffffff','#6ea8d8']))
    elif key=='kan':
        m=int((w-1)/1.2)
        for i in range(m):
            x=x0+1.1+i*(w-2.2)/(m-1); k.box(x,ty-s*.4,.2,.5,.55,.12,RED if i%2 else '#f08a7b',bevel=.04); k.box(x,ty-s*.12,.3,.5,.1,.5,'#f08a7b'); k.box(x+.36,ty-s*.4,.42,.14,.6,.06,W); k.box(x-.42,ty-s*.2,0,.04,.04,.95,DK)
        for i in range(round((w-1)/3.4)): k.box(x0+2+i*3.4,far-s*.35,0,1.2,.4,.6,W)
    elif key in('servis','ybu'):
        m=int((w-1)/ (1.35 if key=='servis' else 1.5)); 
        for i in range(m):
            x=x0+.95+i*(w-1.9)/(m-1); bed(k,x,far-s*1,s,MINT if key=='servis' else '#8fc7e8')
            if key=='servis' and abs(x-door)>1: bed(k,x,c0+s*1.2,-s)
            if key=='ybu': k.box(x+.45,far-s*.4,0,.22,.22,.9,W); k.box(x+.45,far-s*.52,.8,.3,.05,.24,DK)
            if i%2 and i<m-1: wall(k,x+(w-1.9)/(m-1)/2,far-s*.1,x+(w-1.9)/(m-1)/2,far-s*1.9)
        k.box(door,c0+s*3.2,0,2.6,.6,.6,W,bevel=.05); k.box(door,c0+s*3.2,.6,2.7,.7,.06,TEAL)
    elif key=='ameliyathane':
        for i in range(3):
            x=x0+2+i*(w-4)/2; k.box(x,ty-s*1,.35,.6,1.6,.12,'#8fc7e8',bevel=.03); k.box(x,ty-s*1,0,.3,.4,.35,W); k.cyl(x,ty-s*1,1.25,.45,.5,.08,W,20); k.box(x,ty-s*.2,1.3,.06,1.7,.06,W); k.box(x+.9,ty-s*.6,0,.4,.4,.9,W); k.box(x-.95,ty-s*1,.4,.4,.9,.05,'#c9d6d3')
            if i<2: wall(k,x+(w-4)/4,far-s*.1,x+(w-4)/4,c0+s*1.6)
    else:
        m=max(1,int(w/3.1))
        for i in range(m):
            cx=x0+(i+.5)*w/m; desk(k,cx-.75,ty-s*.2,1.1,s); bed(k,cx+.75,ty-s*.1,s)
            if i<m-1: wall(k,x0+(i+1)*w/m,far-s*.1,x0+(i+1)*w/m,c0+s*3)
            if key=='goz': k.box(cx-.1,ty-s*1.3,0,.3,.3,.9,W); k.cyl(cx-.1,ty-s*1.3,.9,.12,.12,.2,DK,12)
            if key=='ekg': k.box(cx+.1,ty-s*.2,0,.34,.34,.7,W); k.box(cx+.1,ty-s*.2,.7,.38,.06,.3,DK)
            if key=='cocuk': k.ball(cx-.1,ty-s*1.6,.2,.2,random.choice([RED,'#f4b942','#6ea8d8']),2)
def lounge(k,x,y):
    k.cyl(x,y,0,.9,.9,.04,MINT,24); k.cyl(x,y,.04,.32,.32,.4,WOOD,16)
    for a in range(4): q=a*math.pi/2+.4; k.box(x+.75*math.cos(q),y+.75*math.sin(q),.0,.42,.42,.3,TEAL,rot=q,bevel=.05)
NF=len(pl['floors'])
for f in range(NF):
    k=Kit(); k.box(0,0,-.3,HALF*2+.6,14.6,.3,'#cfe0db' if PLAN=='universite' else '#e3e8ec' if PLAN=='sehir' else '#e9ddd0',bevel=.06); k.box(0,0,0,HALF*2,2,.012,COR)
    k.box(0,0,.012,HALF*2-1,.12,.006,TEAL)
    rooms={n:d['room'] for n,d in pl['rooms'].items() if d['floor']==f}
    for n,r in rooms.items():
        x0,y0,x1,y1=r; k.box((x0+x1)/2,(y0+y1)/2,0,x1-x0,y1-y0,.012,FL); up=y0>0; c0=y0 if up else y1; far=y1 if up else y0; d=(x0+x1)/2
        wall(k,x0,c0,d-.8,c0); wall(k,d+.8,c0,x1,c0); wall(k,x0,y0,x0,y1); [wall(k,x1,y0,x1,y1) for _ in (0,) if not any(q[0]==x1 and q[1]==y0 for q in rooms.values())]; wall(k,x0,far,x1,far); furnish(k,n,r)
    if PLAN=='universite':
        wall(k,12,1,12,7); wall(k,9,7,12,7); k.box(10.5,4.4,0,3,5.2,.012,COR)          # asansör ve merdiven çekirdeği
        for i in range(8): k.box(9.75,2.2+i*.42,0,1.1,.42,.1+i*.13,'#cfe0db')
        for i in range(2): k.box(11.2,2.6+i*2,0,1.2,1.5,1.3,W); k.box(11.2-.62,2.6+i*2,.02,.04,1.0,1.1,'#9db8b2')
        if f==0:
            wall(k,12,-7,12,-1); k.box(9.5,-4,0,5,6,.012,COR); k.box(9.5,-3.6,0,2.4,.7,.6,W,bevel=.06); k.box(9.5,-3.6,.6,2.5,.8,.06,RED); plant(k,7.6,-6.4); plant(k,11.4,-6.4)
            for x in(8.2,10.8): k.box(x,-7,0,1.9,.06,1.2,'#9fd6d6')
    elif PLAN=='sehir':
        for e in(-1,1):                                                                # yuvarlak uçlar: bahçe terasları
            k.cyl(e*18.1,0,-.3,3.9,3.9,.3,'#e3e8ec',48); k.cyl(e*18.1,0,0,3.5,3.5,.02,'#7fc29b',48); k.box(e*17.2,0,.0,2.2,2,.03,COR)
            for q in range(-3,4):
                a=q*.4; x,y=e*(18.1+3.65*math.cos(a)),3.65*math.sin(a); k.box(x,y,0,.08,1.42,.6,'#a9cdf0',rot=a*e)
            for q in(-.95,-.45,.45,.95): plant(k,e*(18.1+2.7*math.cos(q)),2.7*math.sin(q))
        k.box(0,4,0,6,6,.012,COR); k.box(0,-4,0,6,6,.012,COR)                          # atrium
        wall(k,-3,7,3,7)
        for x in(-1.9,1.9): k.box(x,5.4,0,1.5,1.5,1.45,'#a9cdf0',bevel=.05); k.box(x,4.62,.03,.9,.05,1.15,DK)
        for i in range(8): k.box(0,3.2+i*.4,0,1.5,.4,.1+i*.14,'#cfd9e2')
        if f==0:
            k.cyl(0,-3.4,0,1.5,1.5,.6,W,32); k.cyl(0,-3.4,.6,1.6,1.6,.06,TEAL,32); k.cyl(0,-3.4,.66,.9,.9,.02,W,24)
            for x in(-2.1,2.1): k.box(x,-7,0,1.7,.06,1.25,'#a9cdf0')
            plant(k,-2.5,-6.3); plant(k,2.5,-6.3)
        else: wall(k,-3,-7,3,-7); lounge(k,-1.4,-4.6); lounge(k,1.5,-3.2); plant(k,2.4,-6.4); plant(k,-2.4,-6.4)
    else:
        wall(k,13,1,13,7); wall(k,9,7,13,7); k.box(11,4,0,4,6,.012,COR)
        for i in range(9): k.box(12,2.2+i*.45,0,1.5,.45,.1+i*.13,'#e2d3c3')
        k.box(10,5.6,0,1.4,1.5,1.3,W); k.box(10,4.82,.02,.9,.05,1.1,'#c9b29c')
        if f==0:
            k.box(1.5,-4,0,5,6,.012,COR); k.box(1.5,-3.2,0,2.4,.7,.6,W,bevel=.06); k.box(1.5,-3.2,.6,2.5,.8,.06,RED); plant(k,-.5,-6.4); plant(k,3.5,-6.4)
            for x in(.2,2.8): k.box(x,-7,0,1.9,.06,1.2,'#bfe0dc')
    o=k.build(f'Kat_{f}',colmat(f'Boya{f}')); bake(o,512 if FAST else 2048,f'/tmp/kat_{PLAN}{f}',12 if FAST else 64,.0008); o.hide_render=True
for o in bpy.data.objects: o.hide_render=False
export(os.path.join(ROOT,'frontend/public',pl['glb']),export_animations=False)
sc=bpy.context.scene
for f in range(NF): bpy.data.objects[f'Kat_{f}'].location.z=f*3.2
cd=bpy.data.cameras.new('Onizleme'); co=bpy.data.objects.new('Onizleme',cd); co.location=(20,-28,30); co.rotation_euler=(Vector((0,0,3))-co.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(co); sc.camera=co
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender','hospital_twin.blend' if PLAN=='universite' else f'hospital_twin_{PLAN}.blend'),compress=True)
