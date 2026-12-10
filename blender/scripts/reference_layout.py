"""Coordinate annotations for the photographed still life, and reference-camera reprojection."""
import json
import math
from pathlib import Path
from mathutils import Vector, Matrix
ROOT=Path(__file__).resolve().parents[2]
C=json.loads((ROOT/'src/calibration.js').read_text(encoding='utf-8').split('export const calibration = ')[1].split(';')[0])
H=Matrix([C['unitFaceToPixels'][i:i+3] for i in [0,3,6]])
def on_ray(x,y,elevation=0):
    u,v,q=H.inverted() @ Vector((x*C['imageWidth']/800,y*C['imageHeight']/450,1.))
    p=Vector((3.2*u/q,-(v/q-.5)*C['bookDepth'],C['surfaceY']))
    a,b,c=C['position'];eye=Vector((a,-c,b))
    return eye+(p-eye)*((elevation-eye.z)/(p.z-eye.z))
def calibrated_camera(camera):
    a,b,c=C['position'];camera.location=(a,-c,b)
    a,b,c=C['target'];target=Vector((a,-c,b))
    a,b,c=C['up'];up=Vector((a,-c,b))
    backward=(camera.location-target).normalized()
    right=up.cross(backward).normalized();vertical=backward.cross(right)
    camera.rotation_euler=Matrix([right,vertical,backward]).transposed().to_euler()
    camera.data.sensor_fit='VERTICAL'
    camera.data.angle_y=math.radians(C['fov'])

