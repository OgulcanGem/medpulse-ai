"""MedPulse arka plan sahnesi: animasyonlu şehir maketi. Kullanım: python blender/city_background.py [--hizli]"""
import sys,os,math,random; sys.path.insert(0,os.path.dirname(__file__))
from common import *
FAST='--hizli' in sys.argv; ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); OUT=os.path.join(ROOT,'frontend/public/models')
random.seed(23); sc=reset(); sc.render.fps=30; sc.frame_start=1; sc.frame_end=601
light(); sc.world.node_tree.nodes['Background'].inputs[1].default_value=.8
paint=colmat()
G,ROAD,LINE,BLD,BLD2,ROOF,TREE,TREE2,WATER='#1d8279','#0d514d','#8fd0c5','#6dbdb1','#8accc0','#4da398','#0f625a','#17766c','#6ed6d9'
# ---- Şehir -----------------------------------------------------------------
c=Kit(); c.box(0,0,-1,190,190,1,G)
XS=[-58,-40,-20,20,40,58]; YS=[-54,-36,-17,17,36,54]
for x in XS: c.box(x,0,0,3.4,150,.04,ROAD)
for y in YS: c.box(0,y,0.005,150,3.4,.04,ROAD)
for x in XS:
    for k in range(-37,38):
        if min(abs(k*2-y) for y in YS)>2.6: c.quad(x,k*2,.06,.12,.9,'z',1,LINE)
for y in YS:
    for k in range(-37,38):
        if min(abs(k*2-x) for x in XS)>2.6: c.quad(k*2,y,.066,.9,.12,'z',1,LINE)
def tree(k,x,y,s=1):
    k.cyl(x,y,0,.09*s,.07*s,.6*s,'#0a4a45',6)
    if random.random()<.5: k.ball(x,y,1.15*s,.62*s,random.choice([TREE,TREE2]),1,(1,1,1.15))
    else: k.cyl(x,y,.45*s,.6*s,0,1.7*s,TREE,8)
def lake(x,y): return ((x+49)/8.0)**2+((y-26.5)/8.2)**2<1
cells=[]
ex=[-75]+XS+[75]; ey=[-75]+YS+[75]
for i in range(len(ex)-1):
    for j in range(len(ey)-1):
        x0,x1,y0,y1=ex[i]+2.6,ex[i+1]-2.6,ey[j]+2.6,ey[j+1]-2.6
        if ex[i]==-20 and ey[j]==-17: continue        # hastane adası
        if ex[i]==-58 and ey[j]==17:                   # göl parkı
            c.poly([(-49+6.6*math.cos(a/28*math.tau)*(1+.08*math.sin(a*1.7)),26.5+6.8*math.sin(a/28*math.tau)*(1+.06*math.cos(a*2.1))) for a in range(28)],.05,WATER)
            for _ in range(26):
                a=random.random()*math.tau; tree(c,-49+7.6*math.cos(a),26.5+7.7*math.sin(a),random.uniform(.8,1.2))
            continue
        nx=max(1,round((x1-x0)/6.2)); ny=max(1,round((y1-y0)/6.2)); dx,dy=(x1-x0)/nx,(y1-y0)/ny
        for a in range(nx):
            for b in range(ny):
                cx,cy=x0+dx*(a+.5),y0+dy*(b+.5)
                if random.random()<.17:
                    for _ in range(5): tree(c,cx+random.uniform(-dx/2.6,dx/2.6),cy+random.uniform(-dy/2.6,dy/2.6),random.uniform(.8,1.3))
                    continue
                w,d=dx*random.uniform(.55,.8),dy*random.uniform(.55,.8); far=math.hypot(cx,cy); h=random.choice([2.2,3,3.8,4.6,6])*(1 if far<45 else 1.25)
                col=random.choice([BLD,BLD2,BLD]); c.box(cx,cy,0,w,d,h,col); c.box(cx,cy,h,w+.16,d+.16,.16,ROOF)
                if random.random()<.6: c.box(cx+w*.2,cy-d*.15,h+.16,w*.25,d*.25,.5,BLD2)
                for f in range(int(h/1.1)):                       # pencere bantları
                    z=.5+f*1.1
                    for s in (-1,1):
                        for q in range(max(2,int(w/.9))):
                            c.quad(cx-w/2+(q+.5)*w/max(2,int(w/.9)),cy+s*(d/2+.03),z,.42,.5,'y',s,'#2b8a80' if random.random()<.75 else '#ffe9b0')
                        for q in range(max(2,int(d/.9))):
                            c.quad(cx+s*(w/2+.03),cy-d/2+(q+.5)*d/max(2,int(d/.9)),z,.42,.5,'x',s,'#2b8a80')
# cami silueti
c.box(30,-26.5,0,6,6,3,BLD2); c.ball(30,-26.5,3,2.6,'#a9ded5',3)
for sx in (-1,1): c.cyl(30+sx*3.6,-30,0,.32,.26,9,BLD2,12); c.cyl(30+sx*3.6,-30,9,.36,0,1.6,ROOF,12)
# çevre dağlar (Hazarbaba / Harput sırtları)
for k in range(46):
    a=k/46*math.tau+random.uniform(-.05,.05); r=random.uniform(88,104); h=random.uniform(8,17); c.cyl(r*math.cos(a),r*math.sin(a),-1,random.uniform(15,22),random.uniform(1.5,5),h,random.choice(['#17736b','#1b7d74','#13665f']),7,False)
city=c.build('Sehir',paint)
# ---- Hastane ----------------------------------------------------------------
W,W2,GL,AC='#ffffff','#eef6f3','#2a7f80','#e5383b'
h=Kit(); h.box(0,0,0,33.5,27.5,.12,'#3b9b90'); h.box(0,-9.6,.12,33.5,5.2,.03,'#12615b')
def wing(x,y,w,d,fl,fh=1.5):
    H=fl*fh; h.box(x,y,.12,w,d,H,W,bevel=.12)
    h.box(x,y,H+.12,w+.3,d+.3,.22,W2); h.box(x,y,H+.34,w-.5,d-.5,.08,'#cfe6e0')
    for f in range(fl):
        z=.12+f*fh+.45
        for s in (-1,1):
            n=max(2,int(w/1.15))
            for q in range(n): h.quad(x-w/2+(q+.5)*w/n,y+s*(d/2+.03),z,w/n*.66,.75,'y',s,GL)
            n=max(2,int(d/1.15))
            for q in range(n): h.quad(x+s*(w/2+.03),y-d/2+(q+.5)*d/n,z,d/n*.66,.75,'x',s,GL)
    return H
wing(0,3.2,24,5.6,6); wing(-8.6,-2.2,5.4,7,4); wing(8.6,-2.2,5.4,7,4); wing(0,-1.2,9,5,2); wing(0,3.6,6.4,6.6,8)
h.box(0,-4.6,1.9,7,3.2,.2,W); [h.cyl(x,-5.9,.12,.12,.12,1.8,W2,10) for x in (-3,-1,1,3)]
h.box(-13.8,-7.2,.12,4.6,3.6,1.7,W,bevel=.1); h.box(-13.8,-9.3,1.6,4.8,1.6,.18,AC); h.box(-13.8,-8.98,.12,3.2,.1,1.3,GL)   # acil girişi
# haç tabelası
h.box(0,.18,10.2,.62,.18,2.0,AC); h.box(0,.17,10.89,2.0,.18,.62,AC)
# helikopter pisti
h.cyl(8.6,-2.2,6.5,2.5,2.5,.18,'#1b716a',32); h.cyl(8.6,-2.2,6.68,2.2,2.2,.02,W,32); h.cyl(8.6,-2.2,6.7,1.95,1.95,.02,'#1b716a',32)
for sx in(-.55,.55): h.box(8.6+sx,-2.2,6.72,.26,1.7,.02,W)
h.box(8.6,-2.2,6.72,1.1,.26,.02,W)
for x,y in [(-15,10),(-12,11),(-8,10.6),(-3,11.4),(3,10.8),(7,11.3),(12,10.7),(15,11),(15.4,6),(15.2,1),(15.3,-4),(-15.4,5),(-15.2,0),(5,-11.2+4),(-5,-7.4)]: tree(h,x,y,1.25)
hosp=h.build('Hastane',paint)
bake(city,1024 if FAST else 4096,os.path.join('/tmp','sehir'),8 if FAST else 40,.0006)
bake(hosp,1024 if FAST else 2048,os.path.join('/tmp','hastane'),16 if FAST else 96)
# ---- Dinamik parçalar ---------------------------------------------------------
def kf(o,path,f,val):
    setattr(o,path,val); o.keyframe_insert(path,frame=f)
def linear():
    for a in bpy.data.actions:
        for la in a.layers:
            for st in la.strips:
                for cb in st.channelbags:
                    for fc in cb.fcurves:
                        for k in fc.keyframe_points:k.interpolation='LINEAR'
LEN=600
def drive(o,pts,laps=1,off=0.0,z=.05,R=2.0):
    """Kapalı dikdörtgen rota; köşeler yaylı."""
    path=[]
    n=len(pts)
    for i in range(n):
        p,a,b=Vector(pts[i]),Vector(pts[i-1]),Vector(pts[(i+1)%n]); u=(a-p).normalized();v=(b-p).normalized()
        for t in [j/6 for j in range(7)]:
            path.append((p+u*R)*(1-t)**2+p*2*t*(1-t)+(p+v*R)*t**2)
    seg=[(path[(i+1)%len(path)]-path[i]).length for i in range(len(path))]; tot=sum(seg); acc=0; cum=[0]
    for s in seg: cum.append(cum[-1]+s)
    def at(d):
        d%=tot
        for i in range(len(path)):
            if cum[i]<=d<=cum[i+1]+1e-9: return path[i].lerp(path[(i+1)%len(path)],(d-cum[i])/(seg[i] or 1))
    last=None
    for f in range(0,LEN+1,6):
        d=(off+laps*f/LEN)*tot; p,q=at(d),at(d+.35); ang=math.atan2(q.y-p.y,q.x-p.x)
        if last is not None:
            while ang-last>math.pi: ang-=math.tau
            while ang-last<-math.pi: ang+=math.tau
        last=ang; kf(o,'location',f+1,(p.x,p.y,z)); kf(o,'rotation_euler',f+1,(0,0,ang))
vm=colmat('Arac',.45)
def ambulance(i):
    k=Kit(); k.box(-.25,0,.28,2.1,1.0,1.15,'#ffffff',bevel=.08); k.box(1.05,0,.28,.75,.96,.72,'#ffffff',bevel=.08); k.box(1.0,0,.72,.5,.99,.32,'#134e4b')
    k.box(-.25,0,.72,2.12,1.03,.18,AC); k.box(-.4,0,1.43,.5,.16,.02,AC); k.box(-.4,0,1.43,.16,.5,.02,AC)
    for x in(-.85,.9):
        for y in(-.48,.48): k.cyl(x,y+.08 if y<0 else y-.08,.27,.27,.27,.14,'#0a3533',12,rot=Matrix.Rotation(math.pi/2,4,'X'))
    o=k.build(f'Ambulans_{i}',vm); b=Kit(); b.box(.5,0,1.43,.22,.8,.16,'#ff3b30'); s=b.build(f'Tepe_{i}',flat(f'Tepe{i}','#ff3b30',2)); s.parent=o; return o
r1=[(-21,-18),(21,-18),(21,18),(-21,18)]; r2=[(19,-16),(-19,-16),(-19,16),(19,16)]; big=[(-41,-37),(41,-37),(41,37),(-41,37)]; big2=[(39,-35),(-39,-35),(-39,35),(39,35)]
for i,(p,l,o) in enumerate([(r1,2,.1),(r2,2,.55),(big,1,.3)]): drive(ambulance(i),p,l,o)
cols=['#d8f3ec','#0a4a45','#f4b942','#9fdcd2','#ffffff','#e98a6b']
for i in range(22):
    k=Kit(); cc=cols[i%6]; k.box(0,0,.2,1.7,.8,.42,cc,bevel=.1); k.box(-.1,0,.58,.95,.7,.36,'#0c4743',bevel=.08); o=k.build(f'Araba_{i}',vm)
    p=[r1,r2,big,big2][i%4]; drive(o,p,2 if i%4<2 else 1,(i*.137+.03)%1)
# helikopter
k=Kit(); k.ball(0,0,.9,.85,'#ffffff',3,(1.5,.85,.95)); k.ball(.62,0,1.0,.6,'#12615b',2,(1.05,.95,.85)); k.box(-2.1,0,.95,2.6,.22,.26,'#ffffff'); k.box(-3.3,0,1.0,.4,.08,.9,AC); k.box(-.2,0,.72,1.8,1.5,.14,AC,bevel=.05)
for y in(-.62,.62): k.box(0,y,-.08,2.2,.08,.08,'#0a3533'); k.box(.5,y*.85,0,.07,.07,.4,'#0a3533'); k.box(-.5,y*.85,0,.07,.07,.4,'#0a3533')
k.cyl(0,0,1.6,.08,.08,.35,'#0a3533',8); heli=k.build('Helikopter',vm)
k=Kit(); k.box(0,0,0,5.6,.22,.04,'#0a3533'); k.box(0,0,0,.22,5.6,.04,'#0a3533'); rot=k.build('Pervane',vm); rot.parent=heli; rot.location=(0,0,1.95)
for f in range(0,LEN+1,LEN//150): kf(rot,'rotation_euler',f+1,(0,0,f/LEN*math.tau*50))
N=60
for i in range(N+1):
    t=i/N; f=1+t*LEN; a=t*math.tau; land=max(0,math.cos(a))**6
    R=26; x=8.6+R*math.sin(a)*(1-land)*1.0; y=-2.2+R*.8*(1-math.cos(a))*.55*(1-land); z=6.75+15*(1-land)
    kf(heli,'location',f,(x,y,z))
for i in range(N+1):
    t=i/N; e=.004; fn=lambda t:(26*math.sin(t*math.tau),26*.44*(1-math.cos(t*math.tau))); p,q=fn(t-e),fn(t+e); kf(heli,'rotation_euler',1+t*LEN,(0.0,.12*math.sin(t*math.pi),0)); 
la=None
for i in range(N+1):
    t=i/N; ang=t*math.tau; kf(heli,'rotation_euler',1+t*LEN,(-.16*math.sin(t*math.pi),.1*math.sin(t*math.pi),ang))
# bulutlar
cm=flat('Bulut','#e9fffa',0,1)
for i in range(7):
    k=Kit(); 
    for _ in range(5): k.ball(random.uniform(-3.4,3.4),random.uniform(-1.1,1.1),random.uniform(-.2,.7),random.uniform(1.0,1.9),'#ffffff',2,(1.3,1,.75))
    o=k.build(f'Bulut_{i}',cm); x=-60+i*19; y=random.uniform(-32,42); z=random.uniform(18,25)
    kf(o,'location',1,(x,y,z)); kf(o,'location',LEN/2,(x+9,y+2,z+.8)); kf(o,'location',LEN+1,(x,y,z))
linear()
# nabız (EKG) halkası: UV.x çevre boyunca 0..1, parlama web tarafında akar
def ecg(u):
    u%=1; g=lambda m,s,a:a*math.exp(-((u-m)/s)**2)
    return g(.2,.035,.5)+g(.33,.012,-.7)+g(.37,.014,4.2)+g(.415,.014,-1.3)+g(.62,.05,.8)
bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); M=720; S=5; rx,ry=23.8,20.4; rings=[]
P=[Vector((rx*math.cos(i/M*math.tau),ry*math.sin(i/M*math.tau),1.6+ecg(i/M*8)*1.25)) for i in range(M)]
for i in range(M):
    t=(P[(i+1)%M]-P[i-1]).normalized(); n=Vector((math.cos(i/M*math.tau),math.sin(i/M*math.tau),0)); b=t.cross(n).normalized(); n=b.cross(t)
    rings.append([bm.verts.new(P[i]+(n*math.cos(s/S*math.tau)+b*math.sin(s/S*math.tau))*.13) for s in range(S)])
for i in range(M):
    for s in range(S):
        f=bm.faces.new([rings[i][s],rings[(i+1)%M][s],rings[(i+1)%M][(s+1)%S],rings[i][(s+1)%S]]); f.smooth=True
        for l,(uu,vv) in zip(f.loops,[(i/M,s/S),((i+1)/M,s/S),((i+1)/M,(s+1)/S),(i/M,(s+1)/S)]): l[uv].uv=(uu,vv)
me=bpy.data.meshes.new('Nabiz'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('Nabiz',me); sc.collection.objects.link(o); me.materials.append(flat('NabizM','#ffffff',1))
# durum halkası (genel yoğunluk rengiyle boyanır)
k=Kit(); 
for i in range(72): 
    a=i/72*math.tau; k.box(18.9*math.cos(a)*1.0,15.9*math.sin(a),.2,1.0,.34,.14,'#ffffff',a+math.pi/2)
k.build('Durum',flat('DurumM','#ffffff',1))
# ---- Kameralar (her sayfanın bir açısı) ---------------------------------------
CAM={'harita':((46,-52,27),(9,2,3)),'ikiz':((-25,-40,17),(-1,0,4)),'acil':((-33,-27,7.5),(-11,-5,2.2)),'tahmin':((6,-58,38),(0,8,3)),'akis':((38,-20,11),(4,0,3)),'simulasyon':((-46,34,29),(0,2,2)),'veri':((3,-31,5.5),(0,2,6.5))}
for n,(p,t) in CAM.items():
    cd=bpy.data.cameras.new('Kamera_'+n); cd.lens=32; o=bpy.data.objects.new('Kamera_'+n,cd); o.location=p; o.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
    e=bpy.data.objects.new('Hedef_'+n,None); e.location=t; sc.collection.objects.link(e)
os.makedirs(OUT,exist_ok=True)
sc.frame_set(1); sc.camera=bpy.data.objects['Kamera_harita']
export(os.path.join(OUT,'city.glb'),export_animations=True,export_animation_mode='SCENE',export_force_sampling=True,export_frame_step=6)
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender','city_background.blend'),compress=True)
