"""Bake original walnut veneer and two silver-gelatin study prints for the studio."""
from pathlib import Path
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import map_coordinates, gaussian_filter


OUT = Path(__file__).resolve().parents[1] / "materials"
OUT.mkdir(exist_ok=True, parents=True)
rng = np.random.default_rng(1932)
random.seed(1932)


def cloudy(size, rows, cols):
    source = Image.fromarray(np.uint8(rng.random((rows, cols)) * 255))
    return (np.asarray(source.resize(size, Image.Resampling.BICUBIC)).astype(float) - 128) / 128


def wood():
    w, h = 2560, 1536
    y, x = np.indices((h, w), dtype=np.float32)
    offset = 14 * cloudy((w, h), 5, 5) + 7 * cloudy((w, h), 14, 7)
    for cx, cy, strength in [(390, 210, 1), (1500, 850, .7), (2160, 500, .72), (710, 1240, .86)]:
        # The grain bends around a narrow spindle, as in a flat-cut veneer.
        dy = y - cy
        offset += strength * 73 * np.exp(-((x-cx)/430)**2) * (dy/68) * np.exp(-(dy/80)**2)
    coord = np.stack([np.mod(y + offset, h), x])
    line = cloudy((w, h), 1000, 22) 
    fine = map_coordinates(line, coord, order=1, mode="nearest")
    waves = (y + offset) * .225 + 1.5 * cloudy((w, h), 64, 11)
    broad = cloudy((w,h), 80, 9)
    ray = np.clip(np.sin(waves + 2.5 * broad) - .65, 0, 1)
    ray += .48 * np.clip(np.sin(2.11 * waves) - .63, 0, 1)
    variation = 7 * broad + 5.5 * fine - 17 * ray + 4 * cloudy((w,h),10,8)
    pores = gaussian_filter(rng.random((h,w)), sigma=(.35,2.1))
    variation -= 72 * np.clip(pores-.63,0,1)
    variation += rng.normal(0,.9,(h,w))
    rgb = np.stack([144 + variation*1.2, 101 + variation, 70 + variation*.77], axis=-1)
    im = Image.fromarray(np.uint8(np.clip(rgb,0,255)))
    im.save(OUT / "walnut-quartercut.jpg", quality=89, optimize=True)
    grain=gaussian_filter((fine*.20-ray*.68+pores*.23),.68)
    gy,gx=np.gradient(grain)
    normal=np.stack([-gx*.95,gy*.95,np.ones_like(gx)],axis=-1)
    normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
    Image.fromarray(np.uint8(128+normal*126)).resize((1280,768),Image.Resampling.LANCZOS).save(OUT/"walnut-pores.jpg",quality=88)
    grain_light=cloudy((512,512),160,160)
    grain_light += .4*cloudy((512,512),32,32)
    leather=np.clip(np.array([46,45,40])+grain_light[...,None]*11,0,255)
    Image.fromarray(np.uint8(leather)).save(OUT/"camera-vulcanite.jpg",quality=86)
    shadows = Image.new("L",(w,h),0)
    draw=ImageDraw.Draw(shadows)
    def spray(px,py,heading,length,depth):
        turn=random.uniform(-.19,.19)
        ex=px+math.cos(heading+turn)*length
        ey=py+math.sin(heading+turn)*length
        draw.line([(px,py),(ex,ey)],fill=175,width=depth*3+2)
        if depth<=2:
            for j in range(1,6):
                t=j/6
                a=heading+(-1 if j%2 else 1)*random.uniform(.62,1)
                r=random.uniform(40,68)
                pts=[]
                for k in range(28):
                    ang=k/28*math.tau
                    along=r*(.5+.5*math.cos(ang))
                    across=r*.21*math.sin(ang)*(.8+.2*math.cos(ang))
                    pts.append((px+(ex-px)*t+math.cos(a)*along-math.sin(a)*across,
                                py+(ey-py)*t+math.sin(a)*along+math.cos(a)*across))
                draw.polygon(pts,fill=random.randrange(130,220))
        if depth:
            spray(ex,ey,heading+turn+random.uniform(-.41,.34),length*.78,depth-1)
            spray(px+(ex-px)*.55,py+(ey-py)*.55,heading+random.choice([-1,1])*random.uniform(.48,.91),length*.77,depth-1)
    for px,py,ang,s in [(250,0,.71,280),(1650,-170,1.49,190),(2450,250,2.37,245),(2340,1510,-2.24,320),(-70,1310,-.38,260),(605,1540,-1.46,230)]:
        spray(px,py,ang,s,4)
    shade=np.asarray(shadows.filter(ImageFilter.GaussianBlur(9)),dtype=float)/255
    soft=np.asarray(shadows.filter(ImageFilter.GaussianBlur(45)),dtype=float)/255
    value=(1-shade*.22-soft*.16)[...,None]
    Image.fromarray(np.uint8(255*(1-(.65*shade+.35*soft)))).save(OUT/"window-canopy-mask.jpg",quality=87)
    Image.fromarray(np.uint8(np.clip(rgb*value,0,255))).save(OUT/"walnut-daylight.jpg",quality=89,optimize=True)


def photographic_studies():
    width, height = 640, 450
    y, x = np.indices((height,width), dtype=float)
    for slot in range(2):
        mist = cloudy((width,height), 9, 10)
        values = 202 + 17*y/height + mist*3
        for i in range(5):
            horizon = (.33+.095*i) * height
            ridge = cloudy((width, 1), 1, 10+i*2)[0] * (15+1.8*i)
            ridge += cloudy((width,1),1,50)[0] * 3
            ridge += 28*np.sin(x[0]*.006+1.6*i+slot)
            depth = np.maximum(y - ridge - horizon, 0)
            tone = 155 - i*20 + 35*np.exp(-depth/42)
            values = np.where(y > horizon+ridge, tone+mist*2, values)
        im = Image.fromarray(np.uint8(np.clip(values,0,255)), "L")
        draw = ImageDraw.Draw(im)
        def tree(sx, sy, angle, length, radius, steps):
            bend = random.uniform(-.13,.13)
            tip = (sx+length*math.cos(angle+bend), sy+length*math.sin(angle+bend))
            mid = (sx+length*.48*math.cos(angle), sy+length*.48*math.sin(angle))
            draw.line([(sx,sy),mid,tip],fill=36+steps*2,width=max(1,round(radius)))
            if steps:
                tree(*tip,angle+bend+random.uniform(-.34,.12),length*random.uniform(.66,.87),radius*.72,steps-1)
                tree(*mid,angle+bend+random.choice([-1,1])*random.uniform(.32,.74),length*.63,radius*.56,steps-1)
        if slot == 0:
            tree(120,520,-1.75,135,9,6)
            tree(10,485,-1.52,119,7,6)
        else:
            tree(598,480,-1.98,120,8,7)
        grains = np.array(im, dtype=float) + rng.normal(0,3,(height,width))
        tint = np.array([.92,.96,.94]) if slot == 0 else np.array([1.03,.98,.89])
        Image.fromarray(np.uint8(np.clip(grains[...,None]*tint,0,255))).save(OUT/f"ridge-study-{slot+1}.jpg", quality=87)


if __name__ == "__main__":
    wood()
    photographic_studies()
    # Rectify the physical jacket ONLY for the proof render; retain the complete
    # supplied composition as the source and use the measured four edge corners.
    source=next((OUT.parents[1]/"reference/cover").glob("*.png"))
    import cv2
    im=cv2.imdecode(np.fromfile(source,dtype=np.uint8),cv2.IMREAD_COLOR)
    corners=np.float32([[533,145],[1355,196],[1274,823],[332,752]])
    dest=np.float32([[0,0],[999,0],[999,1174],[0,1174]])
    corrected=cv2.warpPerspective(im,cv2.getPerspectiveTransform(corners,dest),(1000,1175))
    cv2.imencode(".png",corrected)[1].tofile(OUT/"book-face-proof.png")
