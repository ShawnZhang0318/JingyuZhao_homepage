"""Blender 5.x: blender -b --factory-startup --python blender/scripts/build_studio.py

Blender +Y is the back of the desk. glTF export maps Blender Z to Three.js Y.
The editable source retains separate construction pieces. For the web export
the still-life meshes are batched by prop and material.
"""
from pathlib import Path
import json
import math
import random
import sys
import bpy
from mathutils import Vector, Matrix
from mathutils.geometry import interpolate_bezier
from math import sin, cos, pi


ROOT = Path(__file__).resolve().parents[2]
BLEND = ROOT / "blender"
OUT = ROOT / "public/models"
sys.path.insert(0,str(BLEND/"scripts"))
from reference_layout import on_ray,calibrated_camera
FRONT = 3.2
DEPTH = 3.75908566
rng = random.Random(46)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0


def collection(name):
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    return group


desk_group = collection("01 walnut writing table")
camera_group = collection("02 rangefinder and leather sling")
foliage_group = collection("03 white cosmos and leaves")
print_group = collection("04 silver gelatin contact prints")
book_group = collection("05 clothbound folio")
proof_group = collection("06 reference camera and proof only")
group = desk_group
parent = None


def register(o, name, material=None):
    o.name = name
    for c in list(o.users_collection):
        c.objects.unlink(o)
    group.objects.link(o)
    o.parent = parent
    if material:
        o.data.materials.append(material)
    return o


def linear(c):
    v = c / 255
    return v / 12.92 if v <= .04045 else ((v+.055)/1.055)**2.4


def mat(name, rgb, roughness=.55, metallic=0, texture=None):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*[linear(v) for v in rgb],1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = m.diffuse_color
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    if texture:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(str(texture), check_existing=True)
        m.node_tree.links.new(node.outputs["Color"], p.inputs["Base Color"])
    return m


wood = mat("Quarter cut walnut, oil and wax", (146,108,74), .62, texture=BLEND/"materials/table-finish.jpg")
normal_img=wood.node_tree.nodes.new("ShaderNodeTexImage")
normal_img.image=bpy.data.images.load(str(BLEND/"materials/walnut-pores.jpg"))
normal_img.image.colorspace_settings.name="Non-Color"
normal=wood.node_tree.nodes.new("ShaderNodeNormalMap")
normal.inputs["Strength"].default_value=.55
wood.node_tree.links.new(normal_img.outputs["Color"],normal.inputs["Color"])
wood.node_tree.links.new(normal.outputs["Normal"],wood.node_tree.nodes["Principled BSDF"].inputs["Normal"])
rough_img=wood.node_tree.nodes.new("ShaderNodeTexImage")
rough_img.image=bpy.data.images.load(str(BLEND/"materials/table-roughness.jpg"))
rough_img.image.colorspace_settings.name="Non-Color"
wood.node_tree.links.new(rough_img.outputs["Color"],wood.node_tree.nodes["Principled BSDF"].inputs["Roughness"])
for node in wood.node_tree.nodes:
    if node.type=="TEX_IMAGE":node.extension="MIRROR"
chrome = mat("Satin nickel camera plate",(194,194,181), .24,.78)
brass = mat("Oxidized brass", (142,112,65),.49,.51)
alloy = mat("Black anodised aluminium",(47,48,46),.34,.67)
black = mat("Vulcanite leatherette",(42,41,36),.86)
embossed=mat("Embossed rangefinder cladding",(47,45,40),.78,texture=BLEND/"materials/camera-vulcanite.jpg")
leather = mat("Dark tan bridle leather", (79,51,35),.61)
stitch = mat("Waxed saddle thread",(150,120,79),.85)
glass = mat("Coated blue-grey lens glass",(43,73,79),.14,.43)
iris = mat("Inner optical reflection",(27,37,45),.19,.36)
paper = mat("Warm rag photographic stock",(233,225,201),.9)
cloth = mat("Olive-black buckram binding",(57,58,46),.88)
stem = mat("Cosmos stem",(90,105,55),.77)
vein = mat("Leaf midrib",(104,120,65),.83)
greens = [mat("Laurel olive "+str(i),col,.69) for i,col in enumerate([(57,83,54),(78,98,64),(98,111,66),(65,90,57)])]
petals = [mat("Ivory silk petals "+str(i), col,.81) for i,col in enumerate([(220,212,179),(235,225,201),(215,207,183)])]
pollen = mat("Ochre pollen",(198,148,56),.85)
anther = mat("Golden anthers",(238,191,77),.84)


def mesh(name, verts, faces, material, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    o = bpy.data.objects.new(name,data)
    register(o,name,material)
    if smooth:
        for poly in data.polygons:
            poly.use_smooth = True
    return o


def box(name, pos, size, material, bevel=.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    o = register(bpy.context.object,name,material)
    for v in o.data.vertices:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    if bevel:
        mod = o.modifiers.new("Soft worn corners","BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.harden_normals = True
        o.modifiers.new("Face normals","WEIGHTED_NORMAL")
    return o


def cylinder(name, pos, radius, depth, material, sides=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=depth,location=pos)
    o = register(bpy.context.object,name,material)
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def ellipsoid(name, pos, scale, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=10,location=pos)
    o = register(bpy.context.object,name,material)
    o.scale = scale
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def path(name, points, radius, material):
    d = bpy.data.curves.new(name,"CURVE")
    d.dimensions = "3D"
    d.resolution_u = 7
    d.bevel_resolution = 2
    d.bevel_depth = radius
    d.use_fill_caps = True
    s = d.splines.new("BEZIER")
    s.bezier_points.add(len(points)-1)
    for b, p in zip(s.bezier_points,points):
        b.co = p
        b.handle_left_type = b.handle_right_type = "AUTO"
    return register(bpy.data.objects.new(name,d),name,material)


def plane(name,width,height,material):
    verts=[(-width/2,-height/2,0),(width/2,-height/2,0),(width/2,height/2,0),(-width/2,height/2,0)]
    o=mesh(name,verts,[(0,1,2,3)],material)
    uv=o.data.uv_layers.new()
    for loop,coord in zip(uv.data,[(0,0),(1,0),(1,1),(0,1)]):
        loop.uv=coord
    return o


def anchor(name, pos, yaw=0):
    o = register(bpy.data.objects.new(name,None),name)
    o.location = pos
    o.rotation_euler.z = yaw
    return o


def ribbon(name, controls, width):
    points=[Vector(p) for p in controls]
    samples=[]
    for i in range(len(points)-1):
        a,b=points[i:i+2]
        before=points[max(0,i-1)]
        after=points[min(i+2,len(points)-1)]
        samples.extend(interpolate_bezier(a,a+(b-before)/6,b-(after-a)/6,b,11)[:-1])
    samples.append(points[-1])
    verts=[]
    for i,p in enumerate(samples):
        t=samples[min(i+1,len(samples)-1)]-samples[max(i-1,0)]
        n=Vector((-t.y,t.x,0)).normalized()
        w=width*(.4+.6*min(1,i/15,(len(samples)-1-i)/15))
        verts.extend([p+n*w/2,p-n*w/2])
    faces=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(samples)-1)]
    o=mesh(name,verts,faces,leather,True)
    mod=o.modifiers.new("Edge thickness","SOLIDIFY")
    mod.thickness=.007
    for side in [0,1]:
        pts=[verts[2*i+side]*.91 + verts[2*i+1-side]*.09+Vector((0,0,.0015)) for i in range(len(samples))]
        path("Strap edge piping",pts[::3],.0027,stitch)


# A single broad top avoids seams under the book. The corresponding UV islands
# are projected at physical scale so the grain flows uninterrupted left to right.
rear_edge=on_ray(400,47,0).y
desk=box("Walnut table",(.45,(rear_edge-8.8)/2,-.16),(18.0,rear_edge+8.8,.32),wood,.025)
uv=desk.data.uv_layers.active
for poly in desk.data.polygons:
    for li in poly.loop_indices:
        v=desk.data.vertices[desk.data.loops[li].vertex_index].co
        uv.data[li].uv=(v.x/9.7+.5,v.y/7.2+.5)

# Upright-facing 35 mm rangefinder resting on its back, with a concentric
# optical assembly, two windows, release and film-advance lever.
group=camera_group
camera_anchor=anchor("Rangefinder and strap",on_ray(104,151,.002),1.06)
parent=camera_anchor
body=anchor("Rangefinder body", (0,0,.366))
body.rotation_euler.x=pi/2
parent=body
box("Leather body",(0,0,.16),(1.22,.73,.32),embossed,.058)
box("Chrome top housing",(0,.265,.18),(1.24,.217,.34),chrome,.03)
box("Bottom plate",(0,-.322,.15),(1.22,.092,.29),chrome,.018)
for xp,w in [(-.41,.19),(.37,.235)]:
    box("Optical window bezel",(xp,.256,.356),(w,.124,.022),alloy,.012)
    box("Optical window glass",(xp,.256,.368),(w-.024,.096,.012),glass,.009)
for radius,depth,z,material in [(.295,.055,.338,chrome),(.278,.10,.402,alloy),(.26,.115,.495,alloy),(.232,.045,.563,chrome),(.223,.052,.602,alloy),(.195,.016,.632,chrome),(.178,.011,.64,iris)]:
    cylinder("Lens turned barrel",(-.06,-.045,z),radius,depth,material,64)
ellipsoid("Convex optical element",(-.06,-.045,.642),(.151,.151,.033),glass)
cylinder("Iris reflection",(-.06,-.045,.672),.064,.003,iris,40)
# Fine anti-reflection coating crescents on the convex glass.
coating=mat("Magenta optical coating",(91,64,94),.18,.44)
for rad,zcol,material in [(.148,.658,coating),(.123,.668,iris),(.103,.671,glass)]:
    path("Lens coating arc", [(-.06+rad*cos(a),-.045+rad*sin(a),zcol) for a in [.38,.59,.81,1.03,1.25,1.48,1.69,1.87]],.004,material)
for i in range(64):
    a=i*pi/32
    x,y=-.06+.257*cos(a),-.045+.257*sin(a)
    ridge=box("Focus ring knurl",(x,y,.488),(.009,.009,.077),chrome if i%8==0 else black)
    ridge.rotation_euler.z=a
for i in range(14):
    a=pi*.06+i*.14
    mark=box("Engraved focus mark",(-.06+.212*cos(a),-.045+.212*sin(a),.632),(.004,.012,.002),paper)
    mark.rotation_euler.z=a-pi/2
for x,r in [(-.43,.098),(.43,.083)]:
    top=cylinder("Milled top dial",(x,.38,.157),r,.068,alloy)
    top.rotation_euler.x=pi/2
    cap=cylinder("Top dial nickel rim",(x,.419,.157),r*.82,.012,chrome)
    cap.rotation_euler.x=pi/2
    for j in range(16):
        a=j*2*pi/16
        cylinder("Dial cap engraving",(x+r*.69*cos(a),.426,.157+r*.69*sin(a)),.0023,.003,black,8).rotation_euler.x=pi/2
for x in [-.54,.55]:
    screw=cylinder("Slotted body screw",(x,.304,.352),.013,.009,alloy,16)
    slot=box("Screw slot",(x,.304,.357),(.018,.002,.001),chrome)
    slot.rotation_euler.z=.37
release=cylinder("Shutter release collar",(.19,.385,.22),.045,.027,brass)
release.rotation_euler.x=pi/2
cylinder("Shutter release head",(.19,.411,.22),.031,.032,chrome).rotation_euler.x=pi/2
path("Optical coating highlight", [(-.167,-.12,.653),(-.140,-.15,.660),(-.119,-.162,.664)],.0028,chrome)
lever=box("Film advance lever",(.39,.40,.22),(.26,.038,.035),chrome,.013)
lever.rotation_euler.y=-.28
for x in [-.61,.61]:
    path("Strap lug",[(x,0,.14),(x*1.054,-.013,.18),(x*1.06,.055,.19),(x,.08,.15)],.014,chrome)
parent=camera_anchor
# Sling loop follows the left/lower contour of the photographed rangefinder.
sling_pixels=[(58,159,.29),(49,169,.09),(33,187,.018),(32,204,.014),(55,215,.016),(83,222,.019),(105,235,.042),(108,242,.065),(99,243,.055),(85,232,.035),(69,220,.018),(53,210,.014),(41,201,.018),(56,188,.025),(86,180,.015),(116,175,.018),(149,161,.026),(165,138,.27)]
inv=Matrix.Rotation(-camera_anchor.rotation_euler.z,3,'Z')
local=[inv@(on_ray(x,y,z)-camera_anchor.location) for x,y,z in sling_pixels]
ribbon("Curved bridle leather neck sling",local,.086)
parent=None

# Contact prints with several degrees of overlap and a larger lower border.
group=print_group
for i,(x,y,z,yaw) in enumerate([(*on_ray(10,250,.009),.40),(*on_ray(66,287,.023),-.40)]):
    parent=anchor("Print mount %d"%i,(x,y,z),yaw)
    box("Paper border",(0,0,0),(1.18,.89,.014),paper,.007)
    image=mat("Ridge contact print %d"%i,(205,198,170),.82,texture=BLEND/f"materials/ridge-study-{i+1}.jpg")
    surface=plane("Original silver gelatin study",1.07,.71,image)
    surface.location=(0,.035,.008)
    parent=None


def leaf(start, end, width):
    a,b=Vector(start),Vector(end)
    axis=b-a
    side=Vector((-axis.y,axis.x,0)).normalized()
    verts=[]
    center=[]
    for j in range(11):
        t=j/10
        fold=sin(pi*t)
        mid=a+axis*t+Vector((0,0,.035*fold))
        center.append(mid+Vector((0,0,.004)))
        for k in (-1,0,1):
            pt=mid+side*k*width*fold**.8+Vector((0,0,-abs(k)*width*.39*fold))
            verts.append(pt)
    faces=[(j*3+k,j*3+k+1,(j+1)*3+k+1,(j+1)*3+k) for j in range(10) for k in range(2)]
    mesh("Folded lanceolate leaf",verts,faces,rng.choice(greens),True)
    path("Fine leaf midrib",center[::2],.0023,vein)


def cosmos(position,radius,tilt):
    p=Vector(position)
    twist=rng.random()*pi
    rotation=Matrix.Rotation(tilt,3,"X") @ Matrix.Rotation(rng.uniform(-.35,.35),3,"Y")
    def world(pt):
        return p+rotation@Vector(pt)
    for k in range(6):
        ang=twist+k*2*pi/6+rng.uniform(-.07,.07)
        long=Vector((cos(ang),sin(ang),0))
        side=Vector((-sin(ang),cos(ang),0))
        r=radius*rng.uniform(.87,1.04)
        verts=[]
        for j in range(9):
            t=j/8
            for l in range(7):
                q=(l-3)/3
                wave=cos(q*6.2)*t*t*.012
                profile=.055+.48*sin(pi*t*.80)**.7
                length=r*(.12+.89*t-.09*t**5*abs(q)**1.5)
                h=r*(.13*sin(pi*t)-.17*t**2+.11*q*q*t)+wave
                verts.append(world(long*length+side*(q*r*profile)+Vector((0,0,h))))
        faces=[(j*7+l,j*7+l+1,(j+1)*7+l+1,(j+1)*7+l) for j in range(8) for l in range(6)]
        mesh("Scalloped cosmos petal",verts,faces,rng.choice(petals),True)
    ellipsoid("Flower receptacle",p,(radius*.22,radius*.22,radius*.115),pollen)
    # One mesh with many little radial pollen cups.
    vs,fs=[],[]
    for j in range(30):
        a=j*2.4
        r=radius*.20*math.sqrt(j/30)
        c=world((cos(a)*r,sin(a)*r,radius*.083))
        n=len(vs)
        for dx,dy,dz in [(-.003,0,0),(0,-.003,0),(.003,0,0),(0,.003,0),(0,0,.009)]:
            vs.append(c+Vector((dx,dy,dz)))
        fs.extend([(n+i,n+(i+1)%4,n+4) for i in range(4)])
    mesh("Radial pollen cups",vs,fs,anther)


group=foliage_group
# Asymmetric sprays converge outside the hero area and lie along the table.
# White blossom spray along the top left, green foliage at top right and lower left.
# Center locations trace the original photograph. These are also editable 3D props beyond its frame.
for cluster,basepx,ends in [
    (0,(-34,65,.16),[(64,70,.31),(114,40,.39),(163,22,.43),(227,22,.42),(285,44,.32),(343,19,.39)]),
    (1,(839,13,.34),[(675,15,.64),(609,44,.63),(741,79,.38),(704,96,.34)]),
    (2,(-28,408,.22),[(19,318,.32),(60,365,.56),(102,398,.41),(136,435,.27)])]:
    base=on_ray(*basepx)
    for i,(px,py,elev) in enumerate(ends):
        tip=on_ray(px,py,elev)
        mid=base.lerp(tip,.51)+Vector((0,.06,.09))
        path("Sunlit flowering branch",[base,mid,tip],.014,stem)
        if cluster!=1:
            cosmos(tip,.088 if i%2 else .115,(-.18,.23,.37)[i%3])
        axis=(tip-base).normalized()
        side=Vector((-axis.y,axis.x,0))
        for j in range(2,11):
            u=j/12
            start=base.lerp(tip,u)+Vector((0,.06*sin(pi*u),.09*sin(pi*u)))
            leafend=start+axis*.14+side*((-1)**j)*rng.uniform(.115,.27)+Vector((0,0,.06))
            leaf(start,leafend,rng.uniform(.04,.08))
for px,py,r in [(166,235,.14),(677,357,.14),(670,258,.074),(697,188,.052),(233,268,.043)]:
    cosmos(on_ray(px,py,.049),r,.18)
group=foliage_group
from orchard import build_orchard
build_orchard(mesh,mat,on_ray,rng,Vector)
group=book_group
front=box("BoardFront",(FRONT/2,0,.158),(FRONT,DEPTH,.024),cloth,.009)
back=box("BoardBack",(FRONT/2,0,.011),(FRONT,DEPTH,.022),cloth,.008)
spine=box("Spine",(-.016,0,.0845),(.056,DEPTH,.169),cloth,.022)
# Bake object offsets into vertices; each node has a shared origin at (0,0,0).
for o in (front,back,spine):
    o.data.transform(Matrix.Translation(o.location))
    o.location=(0,0,0)

# The proof sheet pages and cover are present ONLY in the source and reference
# render. Runtime supplies its flexible folios and full-resolution cover.
group=proof_group
cover_img=BLEND/"materials/book-face-proof.png"
covermat=mat("Original unmodified cover proof",(255,255,255),.86,texture=cover_img)
proof=plane("Proof only — cover ink",FRONT,DEPTH,covermat)
proof.location=(FRONT/2,0,.1706)
box("Proof only — folio edges",(FRONT/2-.008,0,.086),(FRONT-.028,DEPTH-.033,.127),paper,.01)
for i in range(12):
    box("Proof only — page signatures",(FRONT-.015,0,.032+i*.009),(.003,DEPTH-.035,.0011),cloth,.0003)

def aim(obj, target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()


def lamp(name,kind,pos,energy,color,size):
    d=bpy.data.lights.new(name,kind)
    d.energy=energy
    d.color=color
    if kind=="AREA":
        d.shape="DISK"
        d.size=size
    o=bpy.data.objects.new(name,d)
    proof_group.objects.link(o)
    o.location=pos
    aim(o,(.8,0,0))
    return o


lamp("Large west window","AREA",(-3,2.5,5.8),810,(1,.86,.68),1.85)
lamp("Ceiling bounce","AREA",(4,-3,6.3),200,(.87,.92,1),6)
world=bpy.data.worlds.new("Neutral daylight fill")
scene.world=world
world.use_nodes=True
world.node_tree.nodes["Background"].inputs["Color"].default_value=(.67,.70,.72,1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value=.37
camd=bpy.data.cameras.new("Closed folio, inclined overhead")
cam=bpy.data.objects.new("Proof camera",camd)
proof_group.objects.link(cam)
cam.location=(2.0,-6.4,10.5)
camd.lens=47
aim(cam,(.93,.05,0))
calibrated_camera(cam)
scene.camera=cam
scene.render.engine="CYCLES"
scene.cycles.samples=12
scene.cycles.use_denoising=True
scene.render.resolution_x=1000
scene.render.resolution_y=563
scene.render.resolution_percentage=100
scene.render.filepath="//../renders/studio-proof.jpg"
scene.render.image_settings.file_format="JPEG"
scene.render.image_settings.quality=90
scene.view_settings.view_transform="AgX"

for directory in [BLEND/"scenes",BLEND/"renders",OUT]:
    directory.mkdir(parents=True,exist_ok=True)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND/"scenes/studio.blend"))


def select_only(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]


def export(name,objects):
    select_only(objects)
    bpy.ops.export_scene.gltf(filepath=str(OUT/name),export_format="GLB",use_selection=True,
                              export_apply=True,export_yup=True,export_cameras=False,export_lights=False)


def batch(c):
    objects=[o for o in c.objects if o.type in ("MESH","CURVE")]
    select_only(objects)
    bpy.ops.object.convert(target="MESH")
    batches={}
    for o in objects:
        batches.setdefault(o.data.materials[0].name,[]).append(o)
    result=[]
    for name,parts in batches.items():
        select_only(parts)
        basis=parts[0].matrix_world.copy()
        bpy.ops.object.join() if len(parts)>1 else None
        o=bpy.context.view_layer.objects.active
        o.parent=None
        o.matrix_world=basis
        o.name=c.name[3:]+" | "+name
        result.append(o)
    return result


export("book.glb",[front,back,spine])
pieces=[]
for group_to_batch in [desk_group,camera_group,foliage_group,print_group]:
    pieces.extend(batch(group_to_batch))
export("studio.glb",pieces)
for o in pieces:
    o.data.calc_loop_triangles()
print("STUDIO_ASSET_RESULT",json.dumps({"blender":bpy.app.version_string,"batches":len(pieces),
      "triangles":sum(len(o.data.loop_triangles) for o in pieces),"studioBytes":(OUT/"studio.glb").stat().st_size,
      "bookBytes":(OUT/"book.glb").stat().st_size}))
bpy.ops.wm.open_mainfile(filepath=str(BLEND/"scenes/studio.blend"))
bpy.ops.render.render(write_still=True)
