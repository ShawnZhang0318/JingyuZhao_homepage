"""Build the palm-sized red stereo reel viewer.

blender -b --factory-startup --python-exit-code 1 -P blender/scripts/build_projector.py

All input dimensions below use runtime axes: X across, Y up and +Z toward
the viewer. The working blend keeps the component meshes and type editable.
"""
from pathlib import Path
from math import cos, sin, pi, sqrt
import math
import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
housing = []
lever = []


def xyz(x, y, z):
    return (x, -z, y)


def linear(x):
    s = x/255
    return s/12.92 if s < .04045 else ((s+.055)/1.055)**2.4


def material(name, color, rough, metallic=0, coat=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*[linear(c) for c in color], 1)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value = mat.diffuse_color
    node.inputs["Roughness"].default_value = rough
    node.inputs["Metallic"].default_value = metallic
    node.inputs["Coat Weight"].default_value = coat
    node.inputs["Coat Roughness"].default_value = .26
    return mat


red = material("Vermilion moulded phenolic", (209,28,35), .38, coat=.28)
red_lip = material("Polished vermilion edges", (226,42,44), .34, coat=.26)
red_inset = material("Recessed red body panels", (184,23,33), .43, coat=.17)
red_mesh = material("Embossed moulded ridges", (201,27,34), .42)
red_dark = material("Parting lines — oxblood", (83,17,23), .56)
lining = material("Reel channel flocking", (42,30,29), .87)
chrome = material("Nickel spring hinge", (159,156,139), .31,.71)
blue = material("Cornflower advance paddle", (32,146,219), .36, coat=.3)
black = material("Optical seat", (28,28,26), .33, .08)
glass = material("Smoked optical glass", (26,32,31), .15,.37,.3)
ivory = material("Warm ivory screen ink", (246,229,193), .59)


def record(name, obj, mat, group):
    obj.name = name
    obj.data.materials.append(mat)
    group.append(obj)
    return obj


def normals(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()


def make_mesh(name, vertices, faces, mat, group):
    data=bpy.data.meshes.new(name)
    data.from_pydata(vertices,[],faces)
    data.update()
    obj=bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    normals(obj)
    return record(name,obj,mat,group)


def round_edges(obj, radius):
    if radius <= 0:
        return obj
    bevel = obj.modifiers.new("Tool radius", "BEVEL")
    bevel.width = radius
    bevel.segments = 4
    bevel.harden_normals = True
    obj.modifiers.new("Planar face normals","WEIGHTED_NORMAL")
    return obj


def outline(start, segments):
    """Sample cubic segments without losing tangent continuity at joins."""
    result=[start]
    for c1,c2,end in segments:
        prev=result[-1]
        for j in range(1,9):
            t=j/8
            result.append(tuple((1-t)**3*prev[k]+3*(1-t)**2*t*c1[k]+3*(1-t)*t*t*c2[k]+t**3*end[k] for k in (0,1)))
    if math.dist(result[-1],start)<.0001:
        result.pop()
    return result


def slab(name, path, rear, face, mat, radius=0, group=housing):
    n=len(path)
    vertices=[xyz(x,y,z) for z in (rear,face) for x,y in path]
    faces=[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    return round_edges(make_mesh(name,vertices,faces,mat,group),radius)


def bar(name, a, b, radius, mat, group=housing, segments=10):
    p,q=Vector(xyz(*a)),Vector(xyz(*b))
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments,radius=radius,depth=(q-p).length,location=(p+q)*.5)
    obj=bpy.context.object
    obj.rotation_euler=(q-p).to_track_quat("Z","Y").to_euler()
    return record(name,obj,mat,group)


def line(name, coords, radius, mat, group=housing, cyclic=False):
    d=bpy.data.curves.new(name,"CURVE")
    d.dimensions="3D"
    d.bevel_depth=radius
    d.bevel_resolution=2
    spl=d.splines.new("POLY")
    spl.points.add(len(coords)-1)
    for point,p in zip(spl.points,coords):
        point.co=(*xyz(*p),1)
    spl.use_cyclic_u=cyclic
    ob=bpy.data.objects.new(name,d)
    scene.collection.objects.link(ob)
    return record(name,ob,mat,group)


def cut(target, cutter):
    bpy.context.view_layer.objects.active=target
    modifier=target.modifiers.new("Through aperture", "BOOLEAN")
    modifier.operation="DIFFERENCE"
    modifier.solver="EXACT"
    modifier.object=cutter
    bpy.ops.object.modifier_move_to_index(modifier=modifier.name,index=0)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter,do_unlink=True)


def scaled(path,sx,sy,cx=0,cy=0):
    return [(cx+(x-cx)*sx,cy+(y-cy)*sy) for x,y in path]


def revolved(name,x,y,profile,mat):
    # A true lathed optical ring; radius and front depth are independently
    # specified at every profile point. The last pair closes into the first.
    steps=72
    vertices=[xyz(x+r*cos(2*pi*i/steps), y+r*sin(2*pi*i/steps),z) for r,z in profile for i in range(steps)]
    faces=[]
    for j in range(len(profile)):
        for i in range(steps):
            faces.append((j*steps+i,j*steps+(i+1)%steps,((j+1)%len(profile))*steps+(i+1)%steps,((j+1)%len(profile))*steps+i))
    o=make_mesh(name,vertices,faces,mat,housing)
    for f in o.data.polygons:
        f.use_smooth=True
    return o


# Front and rear shells meet around a deliberately open disc slot.
body = outline((-1.47,-.60),[
    ((-1.47,-.37),(-1.45,.48),(-1.44,.630)),
    ((-1.44,.682),(-1.424,.695),(-1.362,.695)),
    ((-1.219,.695),(-1.04,.70),(-.918,.70)),
    ((-.85,.70),(-.82,.664),(-.76,.636)),
    ((-.40,.477),(.40,.477),(.76,.636)),
    ((.82,.664),(.85,.70),(.918,.70)),
    ((1.04,.70),(1.219,.695),(1.362,.695)),
    ((1.424,.695),(1.44,.682),(1.44,.630)),
    ((1.45,.48),(1.47,-.37),(1.47,-.60)),
    ((1.47,-.675),(1.446,-.70),(1.38,-.70)),
    ((.60,-.70),(-.60,-.70),(-1.38,-.70)),
    ((-1.446,-.70),(-1.47,-.675),(-1.47,-.60))])
rear=slab("Rear shell • disc guide",scaled(body,.99,.99),-.40,-.162,red,.036)
front=slab("Front shell • scalloped slot rim",body,-.045,.125,red,.026)
# The center viewing bridge cuts through both shells, with working inlet rails.
opening=outline((-.305,-.017),[
    ((-.31,.018),(-.24,.13),(-.22,.152)),
    ((-.21,.161),(.21,.161),(.22,.152)),
    ((.24,.13),(.31,.018),(.305,-.017)),
    ((.28,-.04),(-.28,-.04),(-.305,-.017))])
for component in [front,rear]:
    cutter=slab("Optical bridge tool",opening,-.65,.75,red_dark,group=[])
    cut(component,cutter)
for side in [-1,1]:
    slab("Internal return rail",[(side*1.23,-.66),(side*1.40,-.65),(side*1.385,.44),(side*1.25,.44)],-.18,-.035,red_dark,.018)
bar("Aperture spring axle",(-.285,-.024,-.19),(.285,-.024,-.19),.014,chrome)

# A raised mould line shadows the side and shoulder of the scalloped brow.
top_contour=scaled(body,.962,.921)
line("Front shell embossed outline",[(x,y,.136) for x,y in top_contour],.0075,red_lip,cyclic=True)
line("Bridge rim",[(x,y,.130) for x,y in opening],.006,red_dark,cyclic=True)

# Two independent moulded tapered ocular housings frame the deep central
# recess. Their lower edges sweep upward on the nasal side of the device.
right=outline((.365,-.062),[
    ((.365,-.002),(.39,.012),(.448,.015)),
    ((.76,.035),(1.34,.047),(1.52,.054)),
    ((1.582,.055),(1.60,.031),(1.60,-.024)),
    ((1.60,-.24),(1.596,-.45),(1.59,-.565)),
    ((1.588,-.629),(1.57,-.647),(1.513,-.652)),
    ((1.13,-.655),(.77,-.59),(.455,-.493)),
    ((.375,-.472),(.356,-.451),(.355,-.38)),
    ((.358,-.248),(.361,-.155),(.365,-.062))])


def edges_at_y(path,y):
    hits=[]
    for (x0,y0),(x1,y1) in zip(path,path[1:]+path[:1]):
        if min(y0,y1)<=y<max(y0,y1):
            hits.append(x0+(x1-x0)*(y-y0)/(y1-y0))
    return sorted(hits)


for side in [-1,1]:
    shape=[(side*x,y) for x,y in right]
    outer=slab("Ocular hood",shape,.10,.340,red,.027)
    inset=scaled(shape,.90,.84,side*.98,-.255)
    inset_ob=slab("Ribbed ocular face",inset,.337,.350,red_inset,.010)
    line("Raised bezel of ocular mould",[(x,y,.350) for x,y in inset],.010,red_lip,cyclic=True)
    x=side*.979
    y=-.255
    for j in range(27):
        row=-.594+j*.023
        edges=edges_at_y(inset,row)
        if len(edges)==2 and edges[1]-edges[0]>.045:
            bar("Fine horizontal tooling",(edges[0]+.013,row,.351),(edges[1]-.013,row,.351),.0028,red_mesh,segments=6)
    revolved("Rolled red lip",x,y,[(.218,.346),(.219,.359),(.208,.378),(.186,.383),(.174,.375),(.174,.347)],red)
    revolved("Optical baffling and retaining ring",x,y,[(.182,.373),(.176,.386),(.158,.391),(.145,.373),(.145,.351),(.182,.351)],black)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=16,location=xyz(x,y,.366))
    lens=bpy.context.object
    lens.scale=(.160,.037,.160)
    for f in lens.data.polygons:
        f.use_smooth=True
    record("Convex smoked ocular",lens,glass,housing)

# A small shaded cove and two converging ribs beneath the sound bridge.
bridge=[(-.344,-.050),(.344,-.050),(.344,-.502),(-.344,-.502)]
cut(front,slab("Nasal recess tool",bridge,-.10,.19,red_dark,group=[]))
points=[]
for j in range(13):
    t=j/12
    for k in range(21):
        x=(k/10-1)
        # The cove recedes below the sight port and softly rises to the outer
        # edges. This recess remains visibly hollow from oblique viewpoints.
        depth=.129-.136*(1-x*x)**1.6*(1-t**1.25)
        points.append(xyz(x*.345,-.049-t*.454,depth))
faces=[(j*21+k,j*21+k+1,(j+1)*21+k+1,(j+1)*21+k) for j in range(12) for k in range(20)]
nasal=make_mesh("Sculpted concave nose saddle",points,faces,red_inset,housing)
for polygon in nasal.data.polygons:
    polygon.use_smooth=True


def text_object(name, string, x, y, z, size, tracking, font):
    d=bpy.data.curves.new(name,"FONT")
    d.body=string
    d.font=font
    d.size=size
    d.space_character=tracking
    d.align_y="CENTER"
    d.extrude=.0007
    obj=bpy.data.objects.new(name,d)
    scene.collection.objects.link(obj)
    obj.location=xyz(x,y,z)
    obj.rotation_euler.x=pi/2
    return record(name,obj,ivory,housing)


# Use Blender's built-in sans face. It travels with the source and exports
# the screen-printed letters as geometry without bundling a system font.
seed_type=bpy.data.curves.new("Typeface lookup","FONT")
font=seed_type.font
text_object("Printed maker name","BareBranches",-.681,.342,.146,.321,1.02,font)
text_object("Printed device type","V I E W E R",.414,.203,.146,.062,1.12,font)
line("Maker's ink frame",[(-1.023,.215,.146),(-.798,.215,.146),(-.798,.454,.146),(-1.023,.454,.146)],.007,ivory,cyclic=True)
for points in [[(-.971,.251),(-.927,.322),(-.889,.364),(-.853,.409)],[(-.927,.322),(-.944,.358),(-.964,.377)],[(-.899,.351),(-.87,.35),(-.845,.363)]]:
    line("Winter twig maker's stamp",[(x,y,.146) for x,y in points],.005,ivory)

# Planar paddle, with a shallow waist and two finger lobes, on a physical
# pivot. The lever is exported as one mesh with a world-Z rotation axis.
pivot=(1.415,.155,-.060)
bar("Pivot pin",(pivot[0],pivot[1],-.188),(pivot[0],pivot[1],.068),.074,chrome,segments=36)
paddle=outline((1.397,.214),[
    ((1.52,.235),(1.637,.303),(1.737,.339)),
    ((1.784,.354),(1.802,.341),(1.79,.299)),
    ((1.731,.138),(1.734,.011),(1.804,-.132)),
    ((1.831,-.184),(1.799,-.199),(1.757,-.171)),
    ((1.624,-.078),(1.50,-.013),(1.395,.019)),
    ((1.374,.085),(1.37,.167),(1.397,.214))])
slab("Blue advance thumb paddle",paddle,-.123,.042,blue,.021,lever)
line("Moulded paddle seam",[(x,y,.040) for x,y in scaled(paddle,.95,.91,1.62,.08)],.003,blue,lever,cyclic=True)
bar("Return shaft",(1.33,.12,-.112),(1.524,.165,-.112),.040,chrome,lever,segments=28)

for folder in [ROOT/"blender/models",ROOT/"blender/renders",ROOT/"public/models"]:
    folder.mkdir(parents=True,exist_ok=True)


def aim(o,point):
    o.rotation_euler=(Vector(point)-o.location).to_track_quat("-Z","Y").to_euler()


bpy.ops.object.camera_add(location=xyz(.92,.59,6.8))
camera=bpy.context.object
camera.name="Reference view — slight three quarter"
camera.data.type="ORTHO"
camera.data.ortho_scale=4.22
aim(camera,xyz(.09,.003,0))
scene.camera=camera
for pos,power,size in [((-3,3.8,4.8),360,3.3),((2.6,.9,3),130,2.8),((1.2,2.7,-2.5),250,2.1)]:
    bpy.ops.object.light_add(type="AREA",location=xyz(*pos))
    l=bpy.context.object
    l.data.energy=power
    l.data.size=size
    aim(l,(0,0,0))
scene.world=bpy.data.worlds.new("Neutral product studio")
scene.world.use_nodes=True
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value=(.22,.205,.18,1)
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value=.42
scene.render.engine="CYCLES"
scene.cycles.samples=16
scene.cycles.use_denoising=True
scene.render.resolution_x=840
scene.render.resolution_y=440
scene.render.resolution_percentage=100
scene.view_settings.view_transform="AgX"
scene.render.filepath="//../renders/projector.png"

# Store an editable articulated assembly in the source; runtime meshes are
# batched only after the .blend file and its product photograph are saved.
control=bpy.data.objects.new("Lever",None)
scene.collection.objects.link(control)
control.location=xyz(*pivot)
bpy.context.view_layer.update()
for obj in lever:
    matrix=obj.matrix_world.copy()
    obj.parent=control
    obj.matrix_world=matrix
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"blender/models/projector.blend"))


def collapse(parts,label,origin):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    o=bpy.context.object
    world=o.matrix_world.copy()
    o.parent=None
    o.matrix_world=world
    scene.cursor.location=xyz(*origin)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    o.name=label
    return o


control.name="Source pivot"
fixed=collapse(housing,"ViewerHousing",(0,0,0))
moving=collapse(lever,"Lever",pivot)
bpy.ops.object.select_all(action="DESELECT")
for ob in [fixed,moving]:
    ob.select_set(True)
    ob.data.calc_loop_triangles()
print("STEREO_VIEWER_EXPORT", len(fixed.data.loop_triangles),len(moving.data.loop_triangles),pivot)
bpy.ops.export_scene.gltf(filepath=str(ROOT/"public/models/projector.glb"),export_format="GLB",use_selection=True,export_yup=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/"blender/models/projector.blend"))
bpy.ops.render.render(write_still=True)
