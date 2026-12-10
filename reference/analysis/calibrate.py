"""Estimate a centered, square-pixel pinhole camera from the cover's four edges."""
from pathlib import Path
import json
import cv2
import numpy as np

root = Path(__file__).resolve().parents[2]
(root/"src").mkdir(exist_ok=True)
image_width, image_height = 1672, 941
width, plane_y = 3.2, 0.1705
# Intersections of the four outer printed-face edges; round corner radii excluded.
# Distinguish the top of the jacket from the lower white board edge / paper block.
pixels = np.float64([[533,145], [1355,196], [1274,823], [332,752]])
unit = np.float32([[0,0], [1,0], [1,1], [0,1]])
H = cv2.getPerspectiveTransform(unit, pixels.astype("f"))
center = np.array([image_width/2,image_height/2])
vx, vz = (H[:2,i]/H[2,i] for i in (0,1))
focal = float(np.sqrt(-(vx-center)@(vz-center)))
K = np.array([[focal,0,center[0]], [0,focal,center[1]], [0,0,1]])
axes = np.linalg.solve(K,H)
depth = width * np.linalg.norm(axes[:,1]) / np.linalg.norm(axes[:,0])
world = np.float64([[0,plane_y,-depth/2],[width,plane_y,-depth/2],
                    [width,plane_y,depth/2],[0,plane_y,depth/2]])
ok, axis_angle, t = cv2.solvePnP(world,pixels,K,None,flags=cv2.SOLVEPNP_ITERATIVE)
assert ok
R, _ = cv2.Rodrigues(axis_angle)
eye = (-R.T@t).flatten()
forward = R[2,:]
up = -R[1,:]
look_at = eye + forward * ((plane_y-eye[1])/forward[1])
reprojected, _ = cv2.projectPoints(world,axis_angle,t,K,None)
errors = np.linalg.norm(reprojected.reshape(-1,2)-pixels,axis=1)
def clean(v):
    a=np.asarray(v)
    return np.round(a,11).tolist()
camera = dict(imageWidth=image_width,imageHeight=image_height,bookWidth=width,bookDepth=clean(depth),
              surfaceY=plane_y, fov=clean(np.rad2deg(2*np.arctan(image_height/(2*focal)))),
              position=clean(eye),target=clean(look_at),up=clean(up),cornersPx=pixels.tolist(),
              maxErrorPx=clean(np.max(errors)),unitFaceToPixels=clean(H.ravel()))
header = """/**
 * First-frame pinhole estimate for the supplied 1672 × 941 photograph.
 * Use PerspectiveCamera(fov, 1672/941, near, far), set position and up, then lookAt(target).
 * The four measured image points start at the far spine corner and continue clockwise.
 * Vectors use Three.js coordinates. H maps face coordinates (0..1, 0..1, top left origin)
 * into homogeneous source pixels. Keep the source aspect in a fitted viewport.
 * Reproduce with reference/analysis/calibrate.py. The camera is a geometric estimate.
 */
"""
(root/"src"/"calibration.js").write_text(header+"export const calibration = "+json.dumps(camera,indent=2)+";\n",encoding="utf-8")
print(json.dumps(camera,indent=2))
