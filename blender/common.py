"""Blender (bpy) yardımcıları: renkli kutulardan tek mesh kurma ve Cycles ile ışık pişirme."""
import bpy, bmesh, math, os
from mathutils import Matrix, Vector

def srgb(h):
    h=h.lstrip('#'); f=lambda c:(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)
    return tuple(f(int(h[i:i+2],16)/255) for i in (0,2,4))+(1.0,)

class Kit:
    """Tüm parçaları köşe rengi taşıyan tek bir mesh'te toplar."""
    def __init__(s): s.bm=bmesh.new(); s.col=s.bm.loops.layers.color.new('Col')
    def _paint(s,verts,color,smooth=False):
        c=srgb(color)
        for f in {f for v in verts for f in v.link_faces}:
            f.smooth=smooth
            for l in f.loops: l[s.col]=c
    def box(s,x,y,z,w,d,h,color,rot=0,bevel=0):
        m=Matrix.Translation((x,y,z+h/2))@Matrix.Rotation(rot,4,'Z')@Matrix.Diagonal((w,d,h,1))
        r=bmesh.ops.create_cube(s.bm,size=1,matrix=m); vs=r['verts']
        if bevel:
            es={e for v in vs for e in v.link_edges}
            b=bmesh.ops.bevel(s.bm,geom=list(es),offset=bevel,segments=2,affect='EDGES',profile=.6)
            vs=list({v for f in b['faces'] for v in f.verts}|{v for v in vs if v.is_valid})
        s._paint(vs,color); return vs
    def quad(s,x,y,z,w,h,axis,sign,color):
        """Tek yüzlü panel (pencere, yol çizgisi). axis: 'x'|'y'|'z' normal yönü."""
        if axis=='z': v=[(x-w/2,y-h/2,z),(x+w/2,y-h/2,z),(x+w/2,y+h/2,z),(x-w/2,y+h/2,z)]
        elif axis=='y': v=[(x-w/2,y,z),(x+w/2,y,z),(x+w/2,y,z+h),(x-w/2,y,z+h)][::1 if sign<0 else -1]
        else: v=[(x,y-w/2,z),(x,y+w/2,z),(x,y+w/2,z+h),(x,y-w/2,z+h)][::1 if sign>0 else -1]
        f=s.bm.faces.new([s.bm.verts.new(q) for q in v]); c=srgb(color)
        for l in f.loops:l[s.col]=c
    def cyl(s,x,y,z,r1,r2,h,color,seg=16,smooth=True,rot=None):
        m=Matrix.Translation((x,y,z))@(rot or Matrix.Identity(4))@Matrix.Translation((0,0,h/2))
        r=bmesh.ops.create_cone(s.bm,cap_ends=True,segments=seg,radius1=r1,radius2=max(r2,.001),depth=h,matrix=m)
        s._paint(r['verts'],color,False); return r['verts']
    def ball(s,x,y,z,r,color,sub=2,scale=(1,1,1)):
        m=Matrix.Translation((x,y,z))@Matrix.Diagonal((*scale,1))
        q=bmesh.ops.create_icosphere(s.bm,subdivisions=sub,radius=r,matrix=m); s._paint(q['verts'],color,True); return q['verts']
    def poly(s,pts,z,color):
        f=s.bm.faces.new([s.bm.verts.new((x,y,z)) for x,y in pts]); f.normal_update()
        if f.normal.z<0:f.normal_flip()
        for l in f.loops:l[s.col]=srgb(color)
    def build(s,name,mat):
        me=bpy.data.meshes.new(name); s.bm.to_mesh(me); s.bm.free()
        o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat); return o

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.render.threads_mode='AUTO'
    sc.view_settings.view_transform='Standard'; return sc

def colmat(name='Boya',rough=.85,metal=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']
    a=n.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; n.links.new(a.outputs[0],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; return m

def flat(name,color,emit=0,rough=.6,alpha=1):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=srgb(color); b.inputs['Roughness'].default_value=rough
    if emit: b.inputs['Emission Color'].default_value=srgb(color); b.inputs['Emission Strength'].default_value=emit
    return m

def light(sky='#bfeee6',sky_s=.75,sun_s=3.4,rot=(50,0,-38),angle=4):
    w=bpy.data.worlds.new('Gok'); bpy.context.scene.world=w; w.use_nodes=True
    bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=srgb(sky); bg.inputs[1].default_value=sky_s
    l=bpy.data.lights.new('Gunes','SUN'); l.energy=sun_s; l.angle=math.radians(angle); l.color=(1,.93,.82)
    o=bpy.data.objects.new('Gunes',l); o.rotation_euler=[math.radians(a) for a in rot]; bpy.context.scene.collection.objects.link(o); return o

def bake(o,size,path,samples=48,margin=.0012):
    """Cycles COMBINED ışığı dokuya pişirir ve malzemeyi bu dokuyla değiştirir."""
    sc=bpy.context.scene; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=margin,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    img=bpy.data.images.new(o.name+'_isik',size,size); mat=o.data.materials[0]; nt=mat.node_tree
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=img; nt.nodes.active=t; t.select=True
    sc.cycles.samples=samples; sc.cycles.max_bounces=3; sc.cycles.diffuse_bounces=2
    sc.render.bake.margin=6; sc.render.bake.use_pass_glossy=False
    bpy.ops.object.bake(type='COMBINED',pass_filter={'EMIT','DIRECT','INDIRECT','DIFFUSE'})
    png=path+'.png'; img.filepath_raw=png; img.file_format='PNG'; img.save()
    m2=bpy.data.materials.new(o.name+'_mat'); m2.use_nodes=True; n=m2.node_tree; b=n.nodes['Principled BSDF']
    i2=n.nodes.new('ShaderNodeTexImage'); i2.image=img; n.links.new(i2.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=1
    o.data.materials.clear(); o.data.materials.append(m2)
    ca=o.data.color_attributes
    while len(ca): ca.remove(ca[0])

def export(path,**k):
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_image_format='WEBP',export_image_quality=82,export_apply=True,export_yup=True,export_cameras=True,export_lights=False,**k)
    print('YAZILDI',path,os.path.getsize(path)//1024,'KB')
