"""Gerçekçi arka plan: akşam alacasında acil servis girişi. Ambulanslar, sedye ekibi, trafik. 12 saniyelik kesintisiz döngü.
Kullanım: python blender/acil.py <kamera: genis|giris|yol> <klasör> [--kare 1,60] [--aralik 0:288:1] [--px 1152x480] [--ornek 4] [--kaydet]"""
import sys,os,math,random; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,bmesh
from mathutils import Vector,Matrix,Euler
from common import srgb
A=sys.argv; opt=lambda k,d:(A[A.index(k)+1] if k in A else d)
CAM=A[1]; OUT=A[2]; FPS=24; N=288; random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection
sc.render.engine='CYCLES'; sc.render.fps=FPS; sc.frame_start=0; sc.frame_end=N-1

# ---------------------------------------------------------------- malzemeler
def mat(n,c,rough=.5,metal=0,emit=0,coat=0,alpha=1,bump=0,scale=8,var=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=srgb(c); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat
    if emit: b.inputs['Emission Color'].default_value=srgb(c); b.inputs['Emission Strength'].default_value=emit
    if bump or var:
        g=t.nodes.new('ShaderNodeNewGeometry'); z=t.nodes.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value=scale; z.inputs['Detail'].default_value=5; t.links.new(g.outputs['Position'],z.inputs['Vector'])
        if bump: u=t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; u.inputs['Distance'].default_value=.02; t.links.new(z.outputs[0],u.inputs['Height']); t.links.new(u.outputs[0],b.inputs['Normal'])
        if var:
            h=t.nodes.new('ShaderNodeHueSaturation'); h.inputs['Color'].default_value=srgb(c); r=t.nodes.new('ShaderNodeMapRange'); r.inputs[3].default_value=1-var; r.inputs[4].default_value=1+var; t.links.new(z.outputs[0],r.inputs[0]); t.links.new(r.outputs[0],h.inputs['Value']); t.links.new(h.outputs[0],b.inputs['Base Color'])
    return m
def nolight(m):
    m.cycles.emission_sampling='NONE'; return m
def glass(n,tint='#dff3f0',refl=.12):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); x=t.nodes.new('ShaderNodeMixShader'); a=t.nodes.new('ShaderNodeBsdfTransparent'); a.inputs[0].default_value=srgb(tint); g=t.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=.03; f=t.nodes.new('ShaderNodeFresnel'); f.inputs[0].default_value=1.5
    t.links.new(f.outputs[0],x.inputs[0]); t.links.new(a.outputs[0],x.inputs[1]); t.links.new(g.outputs[0],x.inputs[2]); t.links.new(x.outputs[0],o.inputs[0]); return m
def asphalt():
    m=mat('Asfalt','#1b1e20',.5); t=m.node_tree; b=t.nodes['Principled BSDF']; g=t.nodes.new('ShaderNodeNewGeometry')
    def noise(s,d=4): z=t.nodes.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value=s; z.inputs['Detail'].default_value=d; t.links.new(g.outputs['Position'],z.inputs['Vector']); return z.outputs[0]
    r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.40; r.color_ramp.elements[0].color=(.045,)*3+(1,); r.color_ramp.elements[1].position=.62; r.color_ramp.elements[1].color=(.42,)*3+(1,)
    t.links.new(noise(.22,3),r.inputs[0]); t.links.new(r.outputs[0],b.inputs['Roughness'])
    u=t.nodes.new('ShaderNodeBump'); u.inputs['Distance'].default_value=.006; t.links.new(noise(42,3),u.inputs['Height']); q=t.nodes.new('ShaderNodeMath'); q.operation='MULTIPLY'; q.inputs[1].default_value=1.3; t.links.new(r.outputs[0],q.inputs[0]); t.links.new(q.outputs[0],u.inputs['Strength']); t.links.new(u.outputs[0],b.inputs['Normal']); return m
def facade(n,wall,lit,scale,warm='#ffd9a0',cool='#cfeeff',power=2.2):
    """Uzak binalar: pencereleri gölgelendiricide üretir, bir kısmı ışıklı."""
    m=mat(n,wall,.8); t=m.node_tree; b=t.nodes['Principled BSDF']; g=t.nodes.new('ShaderNodeNewGeometry'); s=t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Position'],s.inputs[0])
    M=lambda op,a,b_=None:(lambda k:(setattr(k,'operation',op),[t.links.new(v,k.inputs[i]) if hasattr(v,'links') else setattr(k.inputs[i],'default_value',v) for i,v in enumerate([a,b_]) if v is not None],k.outputs[0])[2])(t.nodes.new('ShaderNodeMath'))
    h=M('ADD',s.outputs[0],s.outputs[1]); u=M('DIVIDE',h,scale); v=M('DIVIDE',s.outputs[2],3.1); fu,fv=M('FRACT',u),M('FRACT',v)
    w=M('MULTIPLY',M('MULTIPLY',M('GREATER_THAN',fu,.22),M('LESS_THAN',fu,.78)),M('MULTIPLY',M('GREATER_THAN',fv,.3),M('LESS_THAN',fv,.8)))
    c=t.nodes.new('ShaderNodeCombineXYZ'); t.links.new(M('FLOOR',u),c.inputs[0]); t.links.new(M('FLOOR',v),c.inputs[1]); wn=t.nodes.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions='3D'; t.links.new(c.outputs[0],wn.inputs['Vector'])
    on=M('MULTIPLY',w,M('LESS_THAN',wn.outputs[0],lit)); nz=t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Normal'],nz.inputs[0]); on=M('MULTIPLY',on,M('LESS_THAN',M('ABSOLUTE',nz.outputs[2]),.5))
    mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=srgb(warm); mx.inputs[7].default_value=srgb(cool); t.links.new(M('GREATER_THAN',wn.outputs[1] if False else M('FRACT',M('MULTIPLY',wn.outputs[0],17.3)),.62),mx.inputs[0])
    t.links.new(mx.outputs[2],b.inputs['Emission Color']); t.links.new(M('MULTIPLY',on,power),b.inputs['Emission Strength']); rr=t.nodes.new('ShaderNodeMapRange'); rr.inputs[3].default_value=.8; rr.inputs[4].default_value=.12; t.links.new(w,rr.inputs[0]); t.links.new(rr.outputs[0],b.inputs['Roughness']); return nolight(m)
WHITE=mat('Beyaz','#eef1f0',.55,var=.05,scale=.7); PANEL=mat('Panel','#cfd8d6',.5,var=.08,scale=.5); DARK=mat('Koyu','#20302f',.4); STEEL=mat('Celik','#9aa5a6',.28,1); CONC=mat('Beton','#8d9491',.85,bump=.4,scale=14,var=.18); KERB=mat('Bordur','#a9afac',.8,bump=.3,scale=20,var=.12)
GLASS=glass('Cam'); ASP=asphalt(); GRASS=mat('Cim','#1c4a30',.95,bump=1,scale=22,var=.5); LEAF=mat('Yaprak','#255a38',.6,var=.45,scale=2.2); BARK=mat('Kabuk','#3b2d23',.9,bump=.8,scale=18)
PAINT=mat('YolCizgi','#d9dcd6',.6,var=.15,scale=5); YEL=mat('Sari','#e9b51d',.6,var=.12,scale=5)
RED=mat('Kirmizi','#d3202a',.35,coat=.5); TEAL=mat('Petrol','#0e6a63',.45); RUB=mat('Lastik','#0c0d0e',.75); JANT=mat('Jant','#aeb6b8',.3,1)
VAN=mat('Van','#f3f5f4',.28,coat=1); VGL=mat('VanCam','#0b1214',.05,coat=1)
LAMP=mat('Tavan','#fff4e2',.5,emit=9); COOL=nolight(mat('Serin','#cfe9f2',.5,emit=1.25)); WARM=nolight(mat('Sicak','#ffcf8e',.5,emit=1.05)); OFFW=mat('PencereKapali','#142a2e',.06,coat=1)
SRED=mat('TabelaKirmizi','#ff2230',.4,emit=7); SWH=mat('TabelaBeyaz','#f4fffd',.4,emit=5); SBL=mat('TabelaMavi','#2f8dff',.4,emit=5)

# ---------------------------------------------------------------- geometri
def link(o,p=None):
    col.objects.link(o)
    if p: o.parent=p
    return o
def obj(n,me,m,p=None): o=bpy.data.objects.new(n,me); me.materials.append(m) if m else None; return link(o,p)
def box(x,y,z,w,d,h,m,p=None,bev=0,rot=0,n='Kutu'):
    """x,y merkez; z taban."""
    b=bmesh.new(); bmesh.ops.create_cube(b,size=1,matrix=Matrix.Diagonal((w,d,h,1)))
    if bev: bmesh.ops.bevel(b,geom=b.edges[:],offset=min(bev,w/2.1,d/2.1,h/2.1),segments=3,affect='EDGES',profile=.6); [setattr(f,'smooth',True) for f in b.faces]
    me=bpy.data.meshes.new(n); b.to_mesh(me); b.free(); o=obj(n,me,m,p); o.location=(x,y,z+h/2); o.rotation_euler.z=rot; return o
def cyl(x,y,z,r,h,m,p=None,axis='Z',r2=None,seg=28,n='Silindir'):
    b=bmesh.new(); bmesh.ops.create_cone(b,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h)
    for f in b.faces: f.smooth=len(f.verts)==4
    me=bpy.data.meshes.new(n); b.to_mesh(me); b.free(); o=obj(n,me,m,p); o.location=(x,y,z); o.rotation_euler={'Z':(0,0,0),'X':(0,math.pi/2,0),'Y':(math.pi/2,0,0)}[axis]; return o
def poly(pts,z,m,h=0):
    b=bmesh.new(); f=b.faces.new([b.verts.new((x,y,0)) for x,y in pts]); f.normal_update()
    if f.normal.z<0: f.normal_flip()
    if h: r=bmesh.ops.extrude_face_region(b,geom=[f]); bmesh.ops.translate(b,vec=(0,0,h),verts=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(b,faces=b.faces[:]); me=bpy.data.meshes.new('Zemin'); b.to_mesh(me); b.free(); o=obj('Zemin',me,m); o.location.z=z; return o
FP=opt('--yazi','/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'); FONT=bpy.data.fonts.load(FP) if os.path.exists(FP) else None
def text(s,x,y,z,size,m,rot=(math.pi/2,0,0),ext=.04,p=None,al='CENTER'):
    c=bpy.data.curves.new('Yazi','FONT'); c.body=s; c.font=FONT or c.font; c.size=size; c.extrude=ext; c.align_x=al; c.align_y='CENTER'; o=bpy.data.objects.new('Yazi_'+s,c); c.materials.append(m); link(o,p); o.location=(x,y,z); o.rotation_euler=rot; return o
def lamp(kind,x,y,z,e,c='#ffe9cc',size=1,sy=None,rot=(0,0,0),p=None,spot=None):
    l=bpy.data.lights.new('Isik',kind); l.energy=e; l.color=srgb(c)[:3]
    if kind=='AREA': l.shape='RECTANGLE'; l.size=size; l.size_y=sy or size
    elif kind=='SPOT': l.spot_size=math.radians(spot or 60); l.spot_blend=.7; l.shadow_soft_size=size
    else: l.shadow_soft_size=size
    o=bpy.data.objects.new('Isik',l); link(o,p); o.location=(x,y,z); o.rotation_euler=rot; return o
def key(o,path,f,v,idx=None):
    if idx is None: setattr(o,path,v); o.keyframe_insert(path,frame=f)
    else: getattr(o,path)[idx]=v; o.keyframe_insert(path,index=idx,frame=f)
def smooth(a,b,t): t=max(0,min(1,(t-a)/(b-a))); return t*t*(3-2*t)

# ---------------------------------------------------------------- gökyüzü: alacakaranlık
w=bpy.data.worlds.new('Gok'); sc.world=w; w.use_nodes=True; t=w.node_tree; bg=t.nodes['Background']; g=t.nodes.new('ShaderNodeTexCoord'); s=t.nodes.new('ShaderNodeSeparateXYZ'); r=t.nodes.new('ShaderNodeValToRGB'); t.links.new(g.outputs['Generated'],s.inputs[0]); t.links.new(s.outputs[2],r.inputs[0])
e=r.color_ramp.elements; e[0].position=0; e[0].color=srgb('#e9a77e'); e[1].position=1; e[1].color=srgb('#0c3550')
for p,c in [(.035,'#d9a58c'),(.10,'#8fa9a8'),(.22,'#4a8a93'),(.5,'#1d5a6c')]: k=e.new(p); k.color=srgb(c)
z=t.nodes.new('ShaderNodeTexNoise'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1.3,1.3,6); t.links.new(g.outputs['Generated'],mp.inputs[0]); t.links.new(mp.outputs[0],z.inputs['Vector']); z.inputs['Scale'].default_value=2.4; z.inputs['Detail'].default_value=7
cr=t.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position=.5; cr.color_ramp.elements[1].position=.78; cr.color_ramp.elements[1].color=(.55,.55,.55,1); t.links.new(z.outputs[0],cr.inputs[0]); mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[7].default_value=srgb('#e7b9a4'); t.links.new(cr.outputs[0],mx.inputs[0]); t.links.new(r.outputs[0],mx.inputs[6]); t.links.new(mx.outputs[2],bg.inputs[0]); bg.inputs[1].default_value=.62
sun=lamp('SUN',0,0,50,.55,'#ffb98c',rot=(math.radians(80),0,math.radians(-62))); sun.data.angle=.2

# ---------------------------------------------------------------- zemin ve yol
poly([(-260,-90),(260,-90),(260,260),(-260,260)],-.12,CONC)
poly([(-160,-12),(160,-12),(160,-1.2),(-160,-1.2)],0,ASP)            # ambulans yolu
poly([(-160,-34),(160,-34),(160,-19),(-160,-19)],0,ASP)              # cadde
poly([(-160,-60),(160,-60),(160,-37),(-160,-37)],0,ASP)
def strip(x0,x1,y0,y1):
    poly([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],-.02,KERB,.17); poly([(x0+.25,y0+.25),(x1-.25,y0+.25),(x1-.25,y1-.25),(x0+.25,y1-.25)],.155,GRASS)
strip(-150,-26,-18.9,-12.1); strip(-13,60,-18.9,-12.1); strip(74,150,-18.9,-12.1); poly([(-26,-19.1),(-13,-19.1),(-13,-11.9),(-26,-11.9)],.0,ASP); poly([(60,-19.1),(74,-19.1),(74,-11.9),(60,-11.9)],0,ASP)
poly([(-150,-36.9),(150,-36.9),(150,-34),(-150,-34)],-.02,CONC,.17)
poly([(-36,-1.2),(36,-1.2),(36,2),(-36,2)],-.02,KERB,.12)
for i in range(-26,27): box(i*5.6,-26.5,.004,2.6,.14,.004,PAINT)
for y in (-19.35,-33.6): box(0,y,.004,300,.12,.004,PAINT)
for i in range(-5,5):
    if i!=-3: box(-19.5+i*0,-20.4-(i+5)*1.35,.004,5,.6,.004,PAINT)
# acil önü: sarı tarama ve kırmızı zemin
box(1.8,-5.9,.004,8.4,4.0,.004,mat('KirmiziZemin','#7d1c20',.45,var=.2,scale=3)); [box(1.8,y,.006,8.6,.14,.005,YEL) for y in(-7.95,-3.85)]; [box(x,-5.9,.006,.14,4.2,.005,YEL) for x in(-2.5,6.1)]
o=text('AMBULANS',1.8,-9.6,.012,1.35,PAINT,rot=(0,0,0),ext=.002)

# ---------------------------------------------------------------- hastane
def windows(x0,x1,z0,floors,y,step,litp,fh=3.6,axis='x',face=-1):
    n=int((x1-x0)/step); W=(x1-x0)/n
    for f in range(floors):
        for i in range(n):
            u=x0+(i+.5)*W; q=random.random(); m=COOL if q<litp*.6 else WARM if q<litp else OFFW; a=(u,y+face*-.10,z0+f*fh+.75); 
            if axis=='x': box(a[0],y-face*.02*-1,a[2],W*.80,.06,2.0,m); box(a[0],y+face*.05,a[2]-.08,W*.80+.1,.16,.08,STEEL)
            else: box(y+face*.02,u,a[2],.06,W*.80,2.0,m)
            if axis=='x' and m is not OFFW and random.random()<.6: box(a[0]+random.uniform(-.2,.2)*W,y+face*.055,a[2]+random.choice([.9,1.2,1.45]),W*.78,.02,2.0-1.45,PANEL)
def block(x0,x1,y0,y1,z0,fl,step,litp,fh=3.6,m=None):
    H=fl*fh; box((x0+x1)/2,(y0+y1)/2,z0,x1-x0,y1-y0,H,m or WHITE); windows(x0+.4,x1-.4,z0,fl,y0,step,litp,fh); windows(y0+.4,y1-.4,z0,fl,x0,step,litp,fh,'y',-1); windows(y0+.4,y1-.4,z0,fl,x1,step,litp,fh,'y',1)
    for f in range(fl+1): box((x0+x1)/2,(y0+y1)/2,z0+f*fh-.12,x1-x0+.35,y1-y0+.35,.26,PANEL)
    box((x0+x1)/2,(y0+y1)/2,z0+H,x1-x0+.3,y1-y0+.3,.9,WHITE)
block(-34,-13,1.4,20,0,5,2.7,.4); block(-13,13,2.6,20,5.2,6,2.6,.42); block(13,36,1.4,20,0,4,2.7,.4); block(-10,12,10,28,5.2,10,2.75,.5)
box(1,9.9,38.6,9,.3,2.6,TEAL); text('HASTANE',1,9.7,39.9,1.9,SWH)
# giriş holü (cam cephe)
GX0,GX1=-13,13; box(0,10,.0,26,16,.1,mat('Hol','#d9dcd4',.16,var=.05,scale=1)); box(0,17.6,0,26,.3,5,mat('HolDuvar','#e6efec',.6)); box(0,10,4.7,26,16,.5,WHITE)
for x in range(-11,13,3):
    for y in (4.5,8.5,12.5): box(x,y,4.62,1.5,.35,.06,LAMP)
for x in range(-13,14,2):
    if x not in(-5,-7): box(x,2.6,.1,.09,.14,4.6,DARK)
box(0,2.6,2.85,26,.12,.1,DARK); box(0,2.6,4.55,26,.16,.2,DARK)
box(4,2.6,.1,18,.03,4.5,GLASS); box(-10.5,2.6,.1,5,.03,4.5,GLASS); box(-6.5,2.6,2.95,3.8,.03,1.6,GLASS)
box(-6.5,2.5,2.78,4.2,.3,.22,DARK); text('ACİL GİRİŞ',-6.5,2.3,2.89,.17,SWH,ext=.01)
door=[]
for s in(-1,1):
    d=box(-6.5+s*.98,2.42,.1,1.9,.05,2.68,GLASS); fr=[box(s2*.93,0,-1.34,.07,.08,2.68,STEEL,d) for s2 in(-1,1)]; box(0,0,-1.32,1.9,.08,.08,STEEL,d); box(0,0,-.35,1.9,.06,.12,RED,d); door.append((d,s))
# danışma bankosu, koltuklar, tabelalar
box(4.5,12,.1,6.5,1,1.1,TEAL,bev=.05); box(4.5,11.9,1.2,6.7,1.2,.07,WHITE); text('DANIŞMA',4.5,17.3,3.4,.75,SWH,ext=.02); box(4.5,17.42,2.75,6,.05,1.3,TEAL)
box(-6.5,17.4,.1,4.4,.1,3,COOL); text('TRİYAJ',-6.5,17.25,3.7,.6,SRED,ext=.02)
for i in range(7): x=8+(i%4)*.75 if i<4 else 2+(i-4)*.75; box(x,5.6,.5,.6,.55,.07,TEAL,bev=.03); box(x,5.85,.57,.6,.06,.55,TEAL,bev=.03); box(x,5.6,.1,.06,.4,.4,STEEL)
# sundurma
box(0,-3.6,4.5,27,11.4,.55,WHITE,bev=.06); box(0,-9.32,4.45,27.1,.1,.72,RED); box(0,-3.6,4.44,26.4,10.8,.07,PANEL)
for x in(-10,-3.4,3.4,10):
    for y in(-7.5,-2.6): box(x,y,4.4,3.4,.32,.06,LAMP)
for x in(-12.2,12.2): [cyl(x,y,2.2,.24,4.5,STEEL) for y in(-8.6,-1.6)]
lamp('AREA',0,-5.2,4.3,620,'#fff0da',22,6); lamp('AREA',0,9,4.4,520,'#fff3e2',20,10)
box(0,-9.0,5.05,12.6,.25,1.9,mat('TabelaZemin','#8f0f18',.4,emit=.35)); text('ACİL',-1.6,-9.2,6.0,1.75,SWH,ext=.05); 
# haç yerine yaşam yıldızı (altı kollu)
def star(x,y,z,r,m,p=None,rot=(math.pi/2,0,0),th=.06):
    e=bpy.data.objects.new('Yildiz',None); link(e,p); e.location=(x,y,z); e.rotation_euler=rot
    for i in range(3): box(0,0,-th/2,r*.56,r*2,th,m,e,rot=i*math.pi/3)
    return e
star(3.6,-9.2,6.0,.72,SBL); box(0,-9.0,6.95,12.6,.3,.08,STEEL)
# yan tabela (totem)
box(-24.6,-13.6,.1,2.4,.5,6.6,TEAL,bev=.05); box(-24.6,-13.9,4.9,2.2,.06,1.5,RED); text('ACİL',-24.6,-13.95,5.65,.72,SWH,ext=.02); text('↑  Ambulans',-24.6,-13.88,4.0,.3,SWH,ext=.01); text('←  Poliklinik',-24.6,-13.88,3.35,.3,SWH,ext=.01); text('P  Otopark',-24.6,-13.88,2.7,.3,SWH,ext=.01)

# ---------------------------------------------------------------- çevre
FA=[facade(f'Bina{i}',c,l,s_) for i,(c,l,s_) in enumerate([('#6d7a78',.32,2.9),('#7d7468',.28,3.4),('#4f6165',.36,2.5),('#8a8f8a',.25,3.8)])]
for i in range(150):
    a=random.uniform(-.12,math.pi+.12); R=random.uniform(62,230); x,y=R*math.cos(a)*1.15,22+R*math.sin(a)*.95
    if abs(x)<44 and y<40: continue
    box(x,y,0,random.uniform(11,20),random.uniform(11,18),random.uniform(9,24)*(1 if R<120 else 1.5),random.choice(FA),rot=random.choice([0,0,.12,-.1]))
for x in range(-140,150,17): box(x,-68-random.random()*4,0,14,12,random.uniform(12,22),random.choice(FA))
# ağaçlar: yaprak kümesi tek mesh, örneklenir
def cluster():
    b=bmesh.new()
    for _ in range(520):
        v=Vector([random.gauss(0,1) for _ in range(3)]).normalized()*random.uniform(.35,1)*.8; m=Matrix.Translation(v)@Euler([random.uniform(0,6.3) for _ in range(3)]).to_matrix().to_4x4()@Matrix.Diagonal((.105,.06,1,1))
        b.faces.new([b.verts.new(m@Vector(q)) for q in[(-1,-.3,0),(0,-1,0),(1,0,0),(0,1,0),(-1,.3,0)]])
    me=bpy.data.meshes.new('Kume'); b.to_mesh(me); b.free(); me.materials.append(LEAF); return me
CL=[cluster() for _ in range(3)]
def tree(x,y,h=6.5,z=.12):
    e=bpy.data.objects.new('Agac',None); link(e); e.location=(x,y,z); cyl(0,0,h*.27,.16,h*.55,BARK,e,r2=.09,seg=10)
    for i in range(5): a=i*1.26+random.random(); q=cyl(math.cos(a)*.45,math.sin(a)*.45,h*.58,.07,h*.28,BARK,e,r2=.03,seg=7); q.rotation_euler=(-math.sin(a)*.6,math.cos(a)*.6,0)
    for i in range(26):
        o=bpy.data.objects.new('Yaprak',CL[i%3]); link(o,e); v=Vector([random.gauss(0,1) for _ in range(3)]).normalized()*random.uniform(.4,1); o.location=(v.x*h*.27,v.y*h*.27,h*.74+v.z*h*.24); o.scale=[h*.15*random.uniform(.8,1.25)]*3; o.rotation_euler=[random.uniform(0,6) for _ in range(3)]
    ph=random.random()*6.28
    for f in range(0,N+1,12): key(e,'rotation_euler',f,(.010*math.sin(f/N*math.tau*3+ph),.012*math.sin(f/N*math.tau*2+ph),0))
for x in list(range(-146,-28,11))+[24,35,46,57,79,90,101,112]: tree(x+random.uniform(-1.5,1.5),-15.6+random.uniform(-.8,.8),random.uniform(4.8,6.6))
for x in [q for q in range(-140,141,15) if not -45<q<25]: tree(x+random.uniform(-3,3),-35.6,random.uniform(5,7),.1)
for x in(-38,-42,-47,40,45,52,58): tree(x,4+random.uniform(-2,6),random.uniform(6,9),-.1)
def bush(x,y,s=.7):
    for i in range(4): o=bpy.data.objects.new('Cali',CL[i%3]); link(o); o.location=(x+random.uniform(-.5,.5),y+random.uniform(-.25,.25),.35); o.scale=[s*random.uniform(.8,1.1)]*3; o.rotation_euler=[random.uniform(0,6) for _ in range(3)]
for x in range(-32,-14,2): bush(x,.6)
for x in range(15,35,2): bush(x,.6)
for x in range(-11,58,3): bush(x,-13,.55)
# sokak lambaları
for x in range(-120,130,24):
    for y,s in((-18.2,-1),(-34.8,1)):
        cyl(x,y,3.9,.09,7.8,DARK,r2=.06,seg=12); box(x,y+s*.9,7.75,.14,1.9,.1,DARK); box(x,y+s*1.6,7.7,.28,.75,.06,LAMP)
        if abs(x)<80: lamp('SPOT',x,y+s*1.6,7.6,900,'#ffd39a',.25,spot=125)
for x in(-18,-15.5,15.5,18.5,21.5,24.5): cyl(x,-1.6,.5,.09,1,STEEL); cyl(x,-1.6,1.0,.1,.06,LAMP)

# ---------------------------------------------------------------- taşıtlar
def shell(name,prof,wid,m,bev=.07,taper=.88,zt=1.3):
    b=bmesh.new(); f=b.faces.new([b.verts.new((x,-wid/2,z)) for x,z in prof]); r=bmesh.ops.extrude_face_region(b,geom=[f]); bmesh.ops.translate(b,vec=(0,wid,0),verts=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)])
    top=max(z for _,z in prof)
    for v in b.verts:
        if v.co.z>zt: v.co.y*=1-(1-taper)*(v.co.z-zt)/(top-zt)
    bmesh.ops.recalc_face_normals(b,faces=b.faces[:]); bmesh.ops.bevel(b,geom=b.edges[:],offset=bev,segments=4,affect='EDGES',profile=.55,clamp_overlap=True)
    for f in b.faces: f.smooth=True
    me=bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o=obj(name,me,m); q=o.modifiers.new('n','WEIGHTED_NORMAL'); return o
def side(pts,y,m,p,th=.012):
    """x-z düzleminde yan panel."""
    b=bmesh.new(); f=b.faces.new([b.verts.new((x,0,z)) for x,z in pts]); r=bmesh.ops.extrude_face_region(b,geom=[f]); bmesh.ops.translate(b,vec=(0,th,0),verts=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(b,faces=b.faces[:]); me=bpy.data.meshes.new('Yan'); b.to_mesh(me); b.free(); o=obj('Yan',me,m,p); o.location.y=y-th/2; return o
def wheel(p,x,y,r=.36,wd=.25):
    e=bpy.data.objects.new('Teker',None); link(e,p); e.location=(x,y,r); cyl(0,0,0,r,wd,RUB,e,'Y'); s=1 if y>0 else -1; cyl(0,s*wd*.42,0,r*.66,.06,JANT,e,'Y',seg=24)
    for i in range(5): a=i*1.2566; b=box(0,s*wd*.52,-.02,.09,.03,r*.62,STEEL,e); b.location=(math.sin(a)*r*.34,s*wd*.5,math.cos(a)*r*.34); b.rotation_euler=(0,a,0)
    cyl(0,s*wd*.53,0,r*.14,.04,DARK,e,'Y'); return e
def roll(ws,f,d,r=.36):
    for q in ws: key(q,'rotation_euler',f,d/r,1)
def ambulance(name):
    B=shell(name,[(-3.05,.42),(-3.08,2.55),(-2.95,2.72),(1.15,2.72),(1.5,2.6),(2.38,1.62),(3.0,1.38),(3.16,1.05),(3.16,.42)],2.06,VAN,.075,.90,1.45); D=lambda z:(1.03 if z<=1.45 else 1.03*(1-.10*(z-1.45)/1.27))
    for s in(-1,1):
        def pan(pts,m,o=.012):
            q=side(pts,0,m,B); 
            for v in q.data.vertices: v.co.y=s*(D(v.co.z)+(o if v.co.y>0 else -.02))
        pan([(1.0,1.60),(1.0,2.36),(1.42,2.36),(2.12,1.60)],VGL); pan([(-1.0,1.70),(-1.0,2.32),(.35,2.32),(.35,1.70)],VGL)
        pan([(-3.0,1.16),(-3.0,1.46),(2.3,1.46),(2.75,1.16)],RED); pan([(-3.0,1.04),(-3.0,1.12),(2.85,1.12),(2.9,1.04)],mat('Serit','#f2c51f',.4)); pan([(-3.0,.46),(-3.0,.58),(3.0,.58),(3.0,.46)],DARK)
        for x in(-1.08,.46,.95): pan([(x,.62),(x,2.44),(x+.018,2.44),(x+.018,.62)],DARK,.006)
        R=(math.pi/2,0,0 if s<0 else math.pi)
        text('112',-2.15,s*1.012,2.08,.62,RED,R,.004,B); text('AMBULANS',-.35 if s<0 else -.35,s*1.052,1.305,.24,VAN,R,.004,B); star(.62 if False else -1.35 if False else .70,s*1.015,2.08,.2,mat('YildizMavi','#1559b5',.4),B,R,.01)
        box(1.85,s*1.17,1.62,.14,.16,.34,DARK,B,bev=.04)
        for x in(-2.0,2.15): cyl(x,s*.98,.42,.47,.14,DARK,B,'Y',seg=32)
        box(3.07,s*.74,.93,.18,.34,.2,HEAD,B,bev=.05); box(-3.09,s*.88,1.0,.04,.16,.62,TAIL,B,bev=.015); box(-3.06,s*.86,2.45,.06,.2,.12,SRED2,B)
    # ön cam
    b=bmesh.new(); q=[(1.56,-.84,2.55),(1.56,.84,2.55),(2.36,.93,1.68),(2.36,-.93,1.68)]; b.faces.new([b.verts.new((x+.03,y,z+.03)) for x,y,z in q]); me=bpy.data.meshes.new('OnCam'); b.to_mesh(me); b.free(); obj('OnCam',me,VGL,B)
    box(3.13,0,.72,.08,1.1,.26,DARK,B,bev=.02); box(3.12,0,.4,.16,1.9,.2,DARK,B,bev=.05); text('AMBULANS',2.76,0,1.545,.2,RED,(math.radians(22),0,math.pi/2),.002,B)
    # tepe lambası
    box(1.0,0,2.72,.42,1.55,.05,DARK,B); L=[]
    for s,m,c in((-1,BLUEM[name],'#2a62ff'),(1,REDM[name],'#ff1c22')): box(1.0,s*.42,2.77,.34,.66,.15,m,B,bev=.05); L.append(lamp('POINT',1.0,s*.42,3.15,0,c,.18,p=B))
    for s,m in((-1,REDM[name]),(1,BLUEM[name])): box(-2.85,s*.7,2.71,.2,.35,.12,m,B,bev=.04)
    # arka kapılar ve iç aydınlatma
    box(-3.03,0,.62,.02,1.6,1.85,INNER,B); doors=[]
    for s in(-1,1):
        h=bpy.data.objects.new('KapiMentese',None); link(h,B); h.location=(-3.1,s*.9,.6); box(0,-s*.45,0,.05,.88,1.9,VAN,h,bev=.02); box(-.03,-s*.45,1.1,.02,.6,.6,VGL,h); box(-.03,-s*.45,.55,.02,.86,.28,RED,h); doors.append((h,s))
    for s in(-1,1): lamp('SPOT',3.2,s*.74,1.0,260,'#eaf4ff',.08,spot=62,rot=(0,math.radians(-83),0),p=B)
    ws=[wheel(B,x,s*.93) for x in(-2.0,2.15) for s in(-1,1)]; return B,ws,doors,L
HEAD=nolight(mat('Far','#f3f8ff',.2,emit=14)); TAIL=nolight(mat('Stop','#ff1a1a',.3,emit=3)); SRED2=nolight(mat('Stop2','#ff3a2a',.3,emit=2)); INNER=nolight(mat('AmbIc','#eafcff',.5,emit=2.2))
BLUEM={k:nolight(mat('Mavi'+k,'#2a62ff',.3,emit=1)) for k in 'AB'}; REDM={k:nolight(mat('Kirm'+k,'#ff1c22',.3,emit=1)) for k in 'AB'}
PX,PY=2.4,-5.9
def flash(f,k):
    # saniyede iki yumuşak çakma: ışığa duyarlı ziyaretçiler için üçün altında tutulur
    q=(f+k*7)%24; return max(0,1-abs(q-3)/3.5)**.6
def amb_anim(o,xf,on):
    B,ws,doors,L=o; name=B.name[0]
    for f in range(0,N+1,2): x,y,a=xf(f/FPS); key(B,'location',f,(x,y,0)); key(B,'rotation_euler',f,(0,0,a)); roll(ws,f,x)
    for f in range(0,N+1):
        blue,red=flash(f,on),flash(f+12,on); L[0].data.energy=240*blue; L[1].data.energy=240*red; [l.data.keyframe_insert('energy',frame=f) for l in L]
        for M_,v in((BLUEM[name],blue),(REDM[name],red)): i=M_.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']; i.default_value=.5+38*v; i.keyframe_insert('default_value',frame=f)
def lane(x):
    """Park eden araçların önünde açılır, sundurma altında durağa yanaşır: (y, yön)."""
    q=lambda x:PY-2.5*(smooth(-48,-36,x)*(1-smooth(-23,-12,x))+smooth(9,18,x))
    return q(x),math.atan2(q(x+.1)-q(x-.1),.2)
def leave(t):
    u=max(0,t-1.7); x=PX+.5*3.1*min(u,3.2)**2+(max(0,u-3.2)*9.9); return (x,*lane(x))
def arrive(t):
    u=max(0,10.2-t); x=PX-.5*2.6*min(u,3.6)**2-max(0,u-3.6)*9.36; return (x,*lane(x))
Aa,Bb=ambulance('A'),ambulance('B'); amb_anim(Aa,leave,0); amb_anim(Bb,arrive,1)
for f in range(0,N+1,4):
    t=f/FPS
    for h,s in Aa[2]: key(h,'rotation_euler',f,(0,0,-s*2.0*(1-smooth(.35,1.45,t))))
    for h,s in Bb[2]: key(h,'rotation_euler',f,(0,0,-s*2.0*smooth(10.35,11.4,t)))
CARM=[mat(f'Oto{i}',c,.25,metal=.4,coat=1) for i,c in enumerate(['#d9dcdc','#2b3237','#7c1f22','#1f4d6b','#b9bdbc','#e8e6df','#3b4a45'])]; CHEAD=nolight(mat('OtoFar','#fff3dc',.2,emit=16))
def car(i,suv=False):
    k=.18 if suv else 0; c=shell(f'Oto_{i}',[(-2.12,.36),(-2.18,.86),(-1.95,1.0),(-1.42,1.42+k),(-.3,1.50+k),(.32,1.42+k),(1.08,.98),(1.98,.80),(2.14,.62),(2.12,.36)],1.78,CARM[i%len(CARM)],.06,.78,.98)
    for s in(-1,1):
        q=side([(-1.62,1.02),(-1.25,1.34+k),(-.3,1.42+k),(.26,1.35+k),(.86,1.02)],0,VGL,c)
        for v in q.data.vertices: z=v.co.z; v.co.y=s*(.89*(1-.22*(z-.98)/(.52+k))+(.012 if v.co.y>0 else -.02))
        [cyl(x,s*.84,.36,.39,.12,DARK,c,'Y') for x in(-1.32,1.3)]; box(2.1,s*.62,.58,.1,.36,.13,CHEAD,c,bev=.03); box(-2.15,s*.62,.72,.06,.38,.14,TAIL,c,bev=.02)
    for a in(((.36,1.37+k),(1.04,1.0)),((-1.48,1.36+k),(-1.93,1.02))):
        b=bmesh.new(); (x0,z0),(x1,z1)=a; d=.03 if x1>0 else -.03; b.faces.new([b.verts.new(q) for q in[(x0+d,-.62,z0+.02),(x0+d,.62,z0+.02),(x1+d,.78,z1+.03),(x1+d,-.78,z1+.03)]]); me=bpy.data.meshes.new('Cam'); b.to_mesh(me); b.free(); obj('Cam',me,VGL,c)
    lamp('SPOT',2.3,0,.62,150,'#fff0d6',.12,spot=70,rot=(0,math.radians(-84),0),p=c); return c,[wheel(c,x,s*.8,.33,.22) for x in(-1.32,1.3) for s in(-1,1)]
SPAN=156
for i in range(11):
    c,ws=car(i,i%3==0); lane=i%4; y=[-21.2,-24.6,-28.4,-31.8][lane]; d=-1 if lane<2 else 1; off=(i*.0909*7.3+.05)%1; prev=None
    for f in range(0,N+1):
        u=(off+f/N)%1; x=d*(u-.5)*SPAN; key(c,'location',f,(x,y,0))
        if prev is not None and u<prev:   # görüş alanı dışında başa sarma
            for fc in c.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
                fc.keyframe_points[-2].interpolation='CONSTANT'
        prev=u
    c.rotation_euler.z=0 if d>0 else math.pi
    for q in ws: key(q,'rotation_euler',0,0,1); key(q,'rotation_euler',N,round(SPAN/.33/math.tau)*math.tau,1)
for i,x in enumerate([-31,-27.6,20,23.4,26.8,33.6]): c,_=car(20+i,i%2==0); c.location=(x,-3.9,0); c.rotation_euler.z=math.pi/2; [bpy.data.objects.remove(q) for q in list(c.children) if q.type=='LIGHT']

# ---------------------------------------------------------------- insanlar
SKIN=[mat(f'Ten{i}',c,.55) for i,c in enumerate(['#c98f6c','#e0ac86','#a86f4e'])]; HAIR=[mat(f'Sac{i}',c,.6) for i,c in enumerate(['#1d1512','#4a3020','#6d6a66'])]; REF=mat('Reflektor','#eef2ec',.3,emit=.5)
def blob(p,x,y,z,rx,ry,rz,m,n='Parca'):
    b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=18,v_segments=12,radius=1); 
    for v in b.verts: 
        # kapsüle yakın süperelips
        v.co.x=math.copysign(abs(v.co.x)**.82,v.co.x); v.co.y=math.copysign(abs(v.co.y)**.82,v.co.y); v.co.z=math.copysign(abs(v.co.z)**.72,v.co.z)
    for f in b.faces: f.smooth=True
    me=bpy.data.meshes.new(n); b.to_mesh(me); b.free(); o=obj(n,me,m,p); o.location=(x,y,z); o.scale=(rx,ry,rz); return o
def person(top,leg,i=0,vest=False,coat=False,long=False):
    """Yüzü +x yönünde. Kol ve bacaklar menteşeli."""
    r=bpy.data.objects.new('Insan',None); link(r); hip=bpy.data.objects.new('Kalca',None); link(hip,r); hip.location.z=.93; J={}
    blob(hip,0,0,.03,.125,.17,.15,leg); blob(hip,0,0,.33,.13,.19,.30,top); blob(hip,0,0,.50,.12,.215,.13,top)
    if coat: blob(hip,0,0,-.05,.15,.2,.36,top)
    if vest: 
        for z in(.22,.40): q=cyl(0,0,z,.142,.045,REF,hip,seg=24); q.scale=(1,1.42,1)
    blob(hip,.01,0,.66,.05,.055,.09,SKIN[i%3]); blob(hip,.02,0,.80,.095,.078,.125,SKIN[i%3]); blob(hip,-.012,0,.835,.105,.088,.11,HAIR[i%3])
    if long: blob(hip,-.06,0,.72,.06,.08,.15,HAIR[i%3])
    def joint(p,x,y,z): e=bpy.data.objects.new('Eklem',None); link(e,p); e.location=(x,y,z); return e
    for s,k in((-1,'R'),(1,'L')):
        a=joint(hip,0,s*.225,.56); blob(a,0,0,-.13,.055,.055,.18,top); e=joint(a,0,0,-.28); blob(e,0,0,-.11,.043,.043,.15,top); blob(e,0,0,-.27,.04,.03,.06,SKIN[i%3]); J['a'+k],J['e'+k]=a,e
        l=joint(hip,0,s*.095,-.03); blob(l,0,0,-.2,.078,.078,.25,leg); n=joint(l,0,0,-.42); blob(n,0,0,-.18,.058,.058,.24,leg); blob(n,.055,0,-.43,.125,.05,.05,RUB); J['l'+k],J['k'+k]=l,n
    return r,hip,J
def pose(P,f,phase,amp,arms=None,lean=0):
    r,hip,J=P
    for k,s in(('R',1),('L',-1)):
        w=math.sin(phase)*s; key(J['l'+k],'rotation_euler',f,(0,-.48*w*amp,0)); key(J['k'+k],'rotation_euler',f,(0,amp*(.12+.75*max(0,math.sin(phase*1+(0 if s>0 else math.pi)+1.9))),0))
        if arms is None: key(J['a'+k],'rotation_euler',f,(.05*s*0,.42*w*amp,0)); key(J['e'+k],'rotation_euler',f,(0,-.25-.2*amp,0))
        else: key(J['a'+k],'rotation_euler',f,(0,arms,0)); key(J['e'+k],'rotation_euler',f,(0,-.28,0))
    key(hip,'location',f,(0,0,.93-.022*amp*(1-abs(math.cos(phase))))); key(hip,'rotation_euler',f,(0,lean,0))
def follow(P,path,arms=lambda t:None,step=2):
    """path(t)->(x,y,yön). Adım evresi gidilen yola bağlı."""
    d=0; last=None
    for f in range(0,N+1,step):
        t=f/FPS; x,y,a=path(t); 
        v=0 if last is None else math.hypot(x-last[0],y-last[1]); d+=v; last=(x,y); x2,y2,_=path(t+.08); sp=math.hypot(x2-x,y2-y)/.08
        key(P[0],'location',f,(x,y,0)); key(P[0],'rotation_euler',f,(0,0,a)); pose(P,f,d/.42*math.pi*.62,min(1,sp/1.1),arms(t),.05*min(1,sp/1.3))
def track(pts):
    """[(t,x,y,yön)] arasında yumuşak geçiş."""
    def q(t):
        t=t%(N/FPS) if t>N/FPS else t
        for (t0,x0,y0,a0),(t1,x1,y1,a1) in zip(pts,pts[1:]):
            if t<=t1: k=(t-t0)/(t1-t0) if t1>t0 else 0; k=max(0,k); return x0+(x1-x0)*k,y0+(y1-y0)*k,a0+(a1-a0)*k
        return pts[-1][1:]
    return q
def soft(fn,w=.35): # köşeleri yumuşat
    def q(t):
        s=[fn(max(0,min(12,t+w*(i/4-1)))) for i in range(9)]; return tuple(sum(v[j] for v in s)/9 for j in range(3))
    return q
H=math.pi/2
# sedye: 0. karede ambulansın arkasında, sonra acil kapısına
ST=track([(0,PX-4.75,PY,math.pi),(.8,PX-5.0,PY,math.pi),(2.6,PX-7.4,PY+.7,math.pi*.86),(4.0,-6.4,-2.9,H*1.02),(7.2,-6.5,4.2,H),(8.6,-6.5,9.5,H),(12,-6.5,9.5,H)]); SM=soft(ST)
sed=bpy.data.objects.new('Sedye',None); link(sed)
box(0,0,.82,1.95,.62,.06,STEEL,sed,bev=.02); box(-.05,0,.88,1.85,.56,.1,mat('Minder','#d8562a',.6),sed,bev=.04); blob(sed,-.1,0,1.02,.8,.24,.11,mat('Battaniye','#e8eef0',.8,bump=.8,scale=6)); blob(sed,.78,0,1.05,.12,.085,.09,SKIN[1]); blob(sed,.84,0,1.06,.09,.09,.09,HAIR[0]); blob(sed,.42,0,1.03,.22,.25,.11,mat('Hasta','#7fb3c8',.8)); box(.82,0,.97,.32,.44,.06,WHITE,sed,bev=.03)
for s in(-1,1): box(0,s*.33,1.02,1.1,.03,.05,STEEL,sed); [box(x,s*.33,.88,.03,.03,.16,STEEL,sed) for x in(-.5,.5)]; b=box(0,s*.26,.46,1.5,.03,.04,STEEL,sed); b.rotation_euler.y=.42; b=box(0,s*.26,.46,1.5,.03,.04,STEEL,sed); b.rotation_euler.y=-.42; [cyl(x,s*.26,.1,.1,.05,RUB,sed,'Y') for x in(-.72,.72)]
cyl(.6,.34,1.35,.012,.95,STEEL,sed); blob(sed,.6,.34,1.78,.05,.03,.1,mat('Serum','#cfe9f2',.1))
for f in range(0,N+1,2):
    t=f/FPS; x,y,a=SM(t); z=.0
    if t>9: x,y,a=PX-1.7-3.05*smooth(11.2,12,t),PY,math.pi; z=.08*(1-smooth(11.5,12,t))
    key(sed,'location',f,(x,y,z)); key(sed,'rotation_euler',f,(0,0,a)); sed.hide_render=(8.4<t<10.9); sed.keyframe_insert('hide_render',frame=f)
    for c in sed.children: c.hide_render=sed.hide_render; c.keyframe_insert('hide_render',frame=f)
NAVY=mat('Lacivert','#14233f',.7); ORG=mat('Turuncu','#e2561b',.6); SCR=mat('Forma','#1f8f86',.7); LAB=mat('Onluk','#eef1ef',.7); GREY=mat('Gri','#4a5257',.7); BEI=mat('Bej','#b89b76',.7); MAV=mat('Mavi2','#355f8c',.7)
def rider(dx,dy):
    def q(t):
        x,y,a=SM(t); return x+dx*math.cos(a)-dy*math.sin(a),y+dx*math.sin(a)+dy*math.cos(a),a
    return q
def crew(dx,dy,back):
    in_=rider(dx,dy); out=soft(track(back),.3)
    return lambda t: in_(t) if t<8 else out(t)
e0=(PX-4.75,PY)
P1=person(ORG,NAVY,0,vest=True); follow(P1,crew(-1.32,0,[(8,-6.5+0,8.2,H),(8.2,-7,6,-H),(9.9,-6.8,-.5,-H),(11.3,e0[0]+.3,PY+1.1,-H*.55),(12,e0[0]+1.32,PY,math.pi)]),lambda t:-.95*(1-smooth(7,8.2,t))-.95*smooth(11.3,12,t)-.02)
P2=person(ORG,NAVY,2,vest=True,long=True); follow(P2,crew(.35,.62,[(8,-7.1,9.9,H),(8.4,-6,7,-H),(10.3,-5.9,-.8,-H),(11.6,e0[0]-.3,PY-.4,-H*.9),(12,e0[0]-.35,PY-.62,math.pi)]),lambda t:None)
# doktor kapıda karşılar, sedyeyle içeri yürür
P3=person(LAB,GREY,1,coat=True); follow(P3,soft(track([(0,-4.7,.3,-H*.8),(2.6,-4.7,.3,-H*.8),(3.4,-5.0,-.4,-H*1.2),(4.6,-5.2,.2,H),(7.6,-5.3,6.5,H),(8.4,-4,9,H),(9.0,-4,8.5,-H),(11.4,-4.7,.9,-H),(12,-4.7,.3,-H*.8)]),.3))
P4=person(SCR,SCR,1,long=True); follow(P4,soft(track([(0,-8.4,.4,-H*.5),(5,-8.4,.4,-H*.5),(5.5,-8.4,.4,H),(8,-8.4,.4,-H*.4),(12,-8.4,.4,-H*.5)]),.4))
for s in door:
    for f in range(0,N+1,3): t=f/FPS; op=smooth(.6,1.6,t)*(1-smooth(7.4,8.2,t))+smooth(8.5,9.2,t); op=min(1,op); op=op if t<11.4 else op*(1-smooth(11.3,12,t)); key(s[0],'location',f,s[1]*(.98+1.72*op)-6.5,0)
def idle(P,x,y,a):
    P[0].location=(x,y,0); P[0].rotation_euler.z=a; ph=random.random()*6
    for f in range(0,N+1,12): q=f/N*math.tau; pose(P,f,0,0); key(P[1],'rotation_euler',f,(.02*math.sin(q+ph),.02*math.sin(2*q+ph),.12*math.sin(q+ph))); key(P[2]['eR'],'rotation_euler',f,(0,-1.1+.15*math.sin(2*q+ph),0))
idle(person(GREY,NAVY,0),9.2,-.2,-2.2); idle(person(BEI,GREY,1,long=True),10.1,-.5,2.5); idle(person(MAV,NAVY,2),5,13.3,-H); idle(person(SCR,SCR,0,long=True),3.4,13.3,-H); idle(person(LAB,GREY,0,coat=True),-10.8,6,.4); idle(person(SCR,SCR,1),-10,6.4,-2.6)
idle(person(MAV,GREY,0),-21,-.4,-1.0); idle(person(GREY,NAVY,2,long=True),4.2,9.8,H)
# hol içinde yürüyen: duvar arkasından duvar arkasına
P5=person(SCR,SCR,0); follow(P5,lambda t:(12.6-min(t,12)*1.05,7.5,math.pi)); 
P6=person(LAB,NAVY,2,coat=True); follow(P6,lambda t:(-.2+min(t,12)*1.1,15.2,0))
for a in bpy.data.actions:
    for la in a.layers:
        for st in la.strips:
            for cb in st.channelbags:
                for fc in cb.fcurves:
                    for k in fc.keyframe_points:
                        if k.interpolation!='CONSTANT': k.interpolation='LINEAR'

# ---------------------------------------------------------------- kameralar
# konum, bakış, odak uzaklığı, kaydırma (x,y): hareket karenin üst yarısında ve sağda kalsın, alt yarı ıslak zemin
CAMS={'genis':((-19,-41,7.2),(-5.5,0,6.2),30,-.12,-.17),'giris':((-15.5,-17.5,2.1),(-3.6,-2,2.6),29,-.10,-.13),'yol':((15.5,-14.5,1.7),(-2.5,-4,2.4),27,-.10,-.12)}
for n,(p,tg,ln,sx,sy) in CAMS.items():
    c=bpy.data.cameras.new(n); c.lens=ln; c.shift_x=sx; c.shift_y=sy+.073; o=bpy.data.objects.new(n,c); link(o); o.location=p; d=Vector(tg)-Vector(p); o.rotation_euler=d.to_track_quat('-Z','Y').to_euler(); c.dof.use_dof=n!='genis'; c.dof.focus_distance=d.length; c.dof.aperture_fstop=2.8
sc.camera=bpy.data.objects[CAM]
W,Hh=map(int,opt('--px','1152x480').split('x')); r=sc.render; r.resolution_x,r.resolution_y,r.resolution_percentage=W,Hh,100; r.use_persistent_data=True; r.use_motion_blur='--bulanik' in A; r.motion_blur_shutter=.35
c=sc.cycles; c.samples=int(opt('--ornek','4')); c.use_adaptive_sampling=True; c.adaptive_threshold=.05; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'; c.max_bounces=4; c.diffuse_bounces=1; c.glossy_bounces=2; c.transparent_max_bounces=6; c.sample_clamp_indirect=4; c.sample_clamp_direct=20; c.caustics_reflective=False; c.caustics_refractive=False; c.seed=3; c.use_light_tree=True; c.blur_glossy=.6
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=float(opt('--poz','0.35'))
r.image_settings.file_format='JPEG'; r.image_settings.quality=95
os.makedirs(OUT,exist_ok=True)
if '--kaydet' in A: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)),'acil.blend'),compress=True)
if '--kare' in A: fr=[int(q) for q in opt('--kare','0').split(',')]
else: a_,b_,s_=map(int,opt('--aralik',f'0:{N}:1').split(':')); fr=range(a_,b_,s_)
import time
for f in fr:
    p=os.path.join(OUT,f'{f:04d}.jpg')
    if os.path.exists(p) and '--kare' not in A: continue
    t0=time.time(); sc.frame_set(f); sy=time.time()-t0; r.filepath=p; bpy.ops.render.render(write_still=True); print('KARE',f,round(sy,1),round(time.time()-t0,1),flush=True)
