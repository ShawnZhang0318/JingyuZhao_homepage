"""Create the original digital botanical proofs and two silent exercise reels.

Run with a Python environment containing Pillow, NumPy and OpenCV (VP8).
No input photographs or third-party media are used.
"""
from pathlib import Path
import math
import random

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "media"
W, H = 960, 1200
OUT.mkdir(exist_ok=True, parents=True)


def curve(a, b, c, samples=24):
    return [tuple((1-t)**2*x + 2*t*(1-t)*y + t*t*z
                  for x, y, z in zip(a, b, c))
            for t in np.linspace(0, 1, samples)]


def leaf(draw, base, tip, width, shade):
    x, y = base
    dx, dy = tip[0]-x, tip[1]-y
    length = max(1, math.hypot(dx, dy))
    nx, ny = -dy/length, dx/length
    bend = width*.42
    # The unequal margins and off-centre vein soften a repeated leaf stamp.
    edges = []
    for side in (-1, 1):
        edge = []
        for t in np.linspace(0, 1, 16):
            mid = 4*t*(1-t)*bend
            breadth = math.sin(math.pi*t**.8)**.8 * width * side
            edge.append((x+t*dx+(mid+breadth)*nx, y+t*dy+(mid+breadth)*ny))
        edges.append(edge)
    draw.polygon(edges[0]+edges[1][::-1], fill=shade)
    draw.line(curve(base, (x+dx*.49+nx*bend*2, y+dy*.49+ny*bend*2), tip),
              fill=max(0, shade-40), width=1)


def fern(mask, base, control, tip, width, randomizer):
    d = ImageDraw.Draw(mask)
    spine = curve(base, control, tip, 48)
    d.line(spine, fill=186, width=3)
    for i in range(3, 45):
        t = i/47
        x, y = spine[i]
        dx, dy = spine[i+1][0]-x, spine[i+1][1]-y
        length = math.hypot(dx, dy)
        tx, ty = dx/length, dy/length
        nx, ny = -ty, tx
        for side in [-1, 1]:
            reach = width * math.sin(math.pi*t**.74)**.72 * randomizer.uniform(.86,1.12)
            end = x+(nx*side+tx*.5)*reach, y+(ny*side+ty*.5)*reach
            pinna = curve((x,y), (x+nx*side*reach*.5, y+ny*side*reach*.5), end, 16)
            tone = randomizer.randint(154, 232)
            d.line(pinna, fill=tone, width=1)
            for j in range(1, 15):
                s = j/15
                sx, sy = pinna[j]
                l = reach*.215*math.sin(math.pi*s**.63)**.65
                for k in (-1, 1):
                    leaf(d, (sx,sy), (sx+(nx*side*.55+tx*k)*l, sy+(ny*side*.55+ty*k)*l), max(.6,l*.12), tone)


def stems(mask, seed, grasses):
    rnd, d = random.Random(seed), ImageDraw.Draw(mask)
    for _ in range(29 if grasses else 11):
        x = rnd.uniform(-W*.1,W*1.05)
        y = rnd.uniform(H*.06,H*.72)
        pts = curve((x+rnd.uniform(-.5,.5)*W,H*1.2), (x+rnd.uniform(-200,200), H*.53), (x,y), 33)
        tone = rnd.randint(100,225)
        d.line(pts,fill=tone,width=2 if grasses else 4)
        for j in range(3,32,2 if grasses else 5):
            sx,sy = pts[j]
            side = 1 if j//(2 if grasses else 5)%2 else -1
            length = rnd.uniform(30,70) if grasses else rnd.uniform(65,130)
            leaf(d,(sx,sy),(sx+side*length,sy-length*rnd.uniform(.3,.9)),
                 length*(.04 if grasses else .18),tone)
        if grasses:
            for k in range(10):
                doty = y-k*3.6
                leaf(d,(x,doty),(x+(-1 if k%2 else 1)*rnd.uniform(3,9),doty-10),2.3,tone)


def print_plate(index):
    rng = np.random.default_rng(32+index)
    mask = Image.new("L",(W,H))
    if index == 0:
        rnd = random.Random(214)
        fern(mask,(W*.80,H*1.12),(W*.29,H*.55),(W*.38,H*.075),207,rnd)
        fern(mask,(W*.71,H*1.13),(W*.98,H*.77),(W*1.08,H*.29),143,rnd)
        fern(mask,(W*.28,H*1.08),(W*.16,H*.81),(-W*.12,H*.65),125,rnd)
    else:
        stems(mask,92+index,index==1)
    y,x = np.ogrid[0:H,0:W]
    cloud = rng.normal(0, 1, (12,10)).astype(np.float32)
    cloud = cv2.resize(cloud,(W,H),interpolation=cv2.INTER_CUBIC)
    grain = rng.normal(0,1.7,(H,W)) + cloud*3.2
    edge = ((x-W*.45)/W)**2+((y-H*.41)/H)**2
    dark,light = [
        ((16,37,48),(230,225,196)),
        ((56,41,34),(232,216,186)),
        ((43,53,47),(226,223,196)),
    ][index]
    density = np.array(mask.filter(ImageFilter.GaussianBlur(.42)),dtype=float)/255.
    halo = np.array(mask.filter(ImageFilter.GaussianBlur(4.5)),dtype=float)/255
    print_density = np.clip(density*.89+halo*.21,0,1)
    rgb = ((1-print_density[:,:,None])*np.array(dark)
           + print_density[:,:,None]*np.array(light)
           + (grain-18*edge)[:,:,None])
    arr = np.clip(rgb,0,255).astype(np.uint8)
    Image.fromarray(arr).save(OUT/f"contact-{index+1:02}.jpg",quality=92)
    return arr


def reel(plate, index):
    width,height,frames = 640,360,144
    writer = cv2.VideoWriter(str(OUT/f"reel-{index+1:02}.webm"),
                            cv2.VideoWriter_fourcc(*"VP80"),24,(width,height))
    if not writer.isOpened():
        raise RuntimeError("OpenCV's FFmpeg backend must support VP8.")
    rng=np.random.default_rng(index+505)
    for n in range(frames):
        t=(1-math.cos(n/(frames-1)*2*math.pi))*.5
        crop_width=int(735+t*100)
        crop_height=int(crop_width*height/width)
        left=int((W-crop_width)*(.23+.48*t))
        top=int((H-crop_height)*(.45-.24*t))
        image=cv2.resize(plate[top:top+crop_height,left:left+crop_width], (width,height))
        flash=rng.normal(0,1.1)
        grain=rng.normal(0,1.2,(height,width,1))
        image=np.clip(image.astype(float)+flash+grain,0,255).astype(np.uint8)
        writer.write(cv2.cvtColor(image,cv2.COLOR_RGB2BGR))
    writer.release()


if __name__ == "__main__":
    plates = [print_plate(i) for i in range(3)]
    for i in range(2):
        reel(plates[i],i)
