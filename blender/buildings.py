"""Şehir sahnesindeki hastane binasının seçenekleri: şehir hastanesi ve ilçe hastanesi.
Site, seçilen hastaneye göre arka plandaki binayı değiştirir. Kullanım: python blender/buildings.py [sehir|ilce] [--hizli]"""
import sys,os,math,random; sys.path.insert(0,os.path.dirname(__file__))
from common import *
FAST='--hizli' in sys.argv; ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); KIND='ilce' if 'ilce' in sys.argv else 'sehir'
random.seed(11); reset(); light(); bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value=.8
W,W2,GL,AC='#ffffff','#eef6f3','#2a7f80','#e5383b'
h=Kit(); h.box(0,0,0,33.5,27.5,.12,'#3b9b90'); h.box(0,-9.6,.12,33.5,5.2,.03,'#12615b')
def tree(x,y,s=1.25):
    h.cyl(x,y,.1,.12*s,.1*s,.7*s,'#0c4a45',6); h.ball(x,y,1.35*s,.75*s,random.choice(['#0f625a','#17766c']),1,(1,1,1.25))
def wing(x,y,w,d,fl,fh=1.5,wall=W,roof=True):
    H=fl*fh; h.box(x,y,.12,w,d,H,wall,bevel=.12)
    if roof: h.box(x,y,H+.12,w+.3,d+.3,.22,W2); h.box(x,y,H+.34,w-.5,d-.5,.08,'#cfe6e0')
    for f in range(fl):
        z=.12+f*fh+.45
        for s in(-1,1):
            n=max(2,int(w/1.15))
            for q in range(n): h.quad(x-w/2+(q+.5)*w/n,y+s*(d/2+.03),z,w/n*.66,.75,'y',s,GL)
            n=max(2,int(d/1.15))
            for q in range(n): h.quad(x+s*(w/2+.03),y-d/2+(q+.5)*d/n,z,d/n*.66,.75,'x',s,GL)
def tower(x,y,r,fl,fh=1.4,z0=3.1):
    for f in range(fl):
        z=z0+f*fh; h.cyl(x,y,z,r,r,fh*.5,W,48); h.cyl(x,y,z+fh*.5,r-.14,r-.14,fh*.5,'#2f8f97',48)
        for q in range(16): a=q/16*math.tau; h.box(x+(r-.1)*math.cos(a),y+(r-.1)*math.sin(a),z+fh*.5,.14,.14,fh*.5,W,rot=a)
    z=z0+fl*fh; h.cyl(x,y,z,r+.18,r+.18,.3,W,48); h.cyl(x,y,z+.3,r*.55,r*.5,.5,W2,32)
def gable(x,y,w,d,z,rise,color,o=.5):
    a,b=w/2+o,d/2+o; P=[(x-a,y-b,z),(x+a,y-b,z),(x+a,y+b,z),(x-a,y+b,z),(x-a+b*.8,y,z+rise),(x+a-b*.8,y,z+rise)]; v=[h.bm.verts.new(p) for p in P]; c=srgb(color)
    for t in((0,1,5,4),(2,3,4,5),(1,2,5),(3,0,4),(3,2,1,0)):
        f=h.bm.faces.new([v[i] for i in t])
        for l in f.loops: l[h.col]=c
def cross(x,y,z,s=1): h.box(x,y,z,.62*s,.18,2*s,AC); h.box(x,y-.01,z+.69*s,2*s,.18,.62*s,AC)
if KIND=='sehir':
    wing(0,1.6,31,9.5,2); h.box(0,-3.6,1.9,12,3,.2,W); [h.cyl(q*2.2,-4.8,.12,.12,.12,1.8,W2,10) for q in(-2.5,-1.5,-.5,.5,1.5,2.5)]
    tower(-10.2,3.1,3.7,7); tower(0,3.7,4.1,9); tower(10.2,4.6,3.2,7)
    wing(8.6,-2.2,5.4,5.6,4); cross(0,-3.55,3.2,1.0)
    for a,b in((-10.2,0),(0,10.2)): h.box((a+b)/2,3.6,8.3,6,1.5,1.1,'#2f8f97'); h.box((a+b)/2,3.6,9.4,6,1.7,.14,W)      # köprüler
    h.box(-13,-5.2,.12,5.4,3.4,1.7,W,bevel=.1); h.box(-13,-7.2,1.6,5.6,1.6,.18,AC); h.box(-13,-6.94,.12,3.4,.1,1.3,GL)
    h.cyl(8.6,-2.2,6.5,2.5,2.5,.18,'#1b716a',32); h.cyl(8.6,-2.2,6.68,2.2,2.2,.02,W,32); h.cyl(8.6,-2.2,6.7,1.95,1.95,.02,'#1b716a',32)
    for sx in(-.55,.55): h.box(8.6+sx,-2.2,6.72,.26,1.7,.02,W)
    h.box(8.6,-2.2,6.72,1.1,.26,.02,W)
    T=[(-15.6,11),(-11,11.6),(-5,11.2),(4,11.4),(9,11.3),(14.6,11),(15.6,-5.5),(3,-6.6),(-3,-6.6),(6,-6.6)]
else:
    R='#c9683f'; CR='#fff4e6'
    wing(0,3.4,23,6.2,3,wall=CR,roof=False); gable(0,3.4,23,6.2,4.62,2.0,R)
    wing(-8.4,-2.6,6.2,6.4,2,wall=CR,roof=False); gable(-8.4,-2.6,6.4,6.2,3.12,1.6,R)
    wing(8.4,-2.6,6.2,6.4,2,wall=CR,roof=False); gable(8.4,-2.6,6.4,6.2,3.12,1.6,R)
    wing(0,-.6,5.6,3.2,3,wall=W); cross(0,-2.35,2.5,.9); h.box(0,-3.2,1.7,5.4,2.2,.18,R); [h.cyl(q,-4.1,.12,.12,.12,1.6,W,10) for q in(-2.3,2.3)]
    h.box(-13.6,1.8,.12,4,4,1.7,W,bevel=.1); h.box(-13.6,-.8,1.6,4.2,1.6,.18,AC); h.box(-13.6,-.24,.12,2.8,.1,1.3,GL)
    h.box(0,-6.4,.12,6.4,1.0,.08,'#7fc29b'); h.cyl(13.8,2.4,.12,2.2,2.2,.06,'#6ed6d9',28)
    T=[(-15,10),(-11,11),(-7,10),(-2.5,11.3),(2,10.2),(6,11.3),(10.5,10.4),(15,10.6),(15.4,6.4),(12.6,5.4),(15.2,-.6),(12.9,-1),(-15.4,6.6),(-15.2,-4.4),(-13,-5.6),(-3.4,-5),(3.4,-5),(4.2,-1.6),(-4.2,-1.6),(13.4,-5.4)]
for x,y in T: tree(x,y,random.uniform(1.05,1.4))
o=h.build('Hastane',colmat()); bake(o,1024 if FAST else 2048,f'/tmp/bina_{KIND}',12 if FAST else 96)
export(os.path.join(ROOT,f'frontend/public/models/bina_{KIND}.glb'),export_animations=False)
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender',f'building_{KIND}.blend'),compress=True)
