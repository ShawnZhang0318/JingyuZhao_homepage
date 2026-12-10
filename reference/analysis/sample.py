"""Decode the reference in presentation order, index motion, and export timestamped sheets."""
from pathlib import Path
import csv
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
video = next((root / "video").glob("*.mp4"))
out = root / "keyframes"
out.mkdir(exist_ok=True)
capture = cv2.VideoCapture(str(video))
fps = capture.get(cv2.CAP_PROP_FPS)
bookmarks = [0.83, 1.33, 2.67, 7.67, 9.17, 12.33, 13.17, 17.33, 20.33,
             22.50, 26.00, 27.50, 29.33, 32.17, 39.83, 40.00, 42.17,
             49.83, 54.33, 62.00, 69.13]
full_resolution = {round(second * fps) for second in bookmarks}
threshold_ranges = [(0,6),(6,17),(17,26),(26,38),(38,46),(48,52),(52,65)]
frames = {}
motion = []
prev = None
idx = 0
while True:
    ok, bgr = capture.read()
    if not ok: break
    if idx in full_resolution:
        filename = out / f"f{idx:04}_{idx/fps:05.2f}s.jpg"
        Image.fromarray(cv2.cvtColor(bgr,cv2.COLOR_BGR2RGB)).save(filename,quality=90)
    small = cv2.resize(bgr,(192,108),interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    if prev is not None:
        motion.append((idx, round(idx/fps,3), round(float(cv2.absdiff(prev,gray).mean()),3)))
    prev = gray
    if idx % 15 == 0 or (idx % 5 == 0 and any(a <= idx / fps < b for a,b in threshold_ranges)):
        thumb = cv2.resize(bgr,(516,299),interpolation=cv2.INTER_AREA)
        frames[idx]=Image.fromarray(cv2.cvtColor(thumb,cv2.COLOR_BGR2RGB))
    idx += 1
capture.release()
with (root/"analysis"/"frame-motion.csv").open("w",newline="") as f:
    w=csv.writer(f);w.writerow(["frame","seconds","mean_absolute_luma_difference_192x108"]);w.writerows(motion)
font=ImageFont.truetype("C:/Windows/Fonts/consola.ttf",17)
def sheet(keys,stem,width,cols):
    height=round(width*720/1244)
    canvas=Image.new("RGB",(cols*width,((len(keys)+cols-1)//cols)*(height+24)),"#16191b")
    draw=ImageDraw.Draw(canvas)
    for n,i in enumerate(keys):
        x=n%cols*width;y=(n//cols)*(height+24)
        canvas.paste(frames[i].resize((width,height),Image.Resampling.LANCZOS),(x,y))
        draw.text((x+6,y+height+2),f"{i/fps:06.2f}s   f{i:04}",font=font,fill="#e4dbbd")
    canvas.save(out/(stem+".jpg"),quality=88,optimize=True)
overview=[i for i in frames if i%30==0]
for n in range(0,len(overview),12):sheet(overview[n:n+12],f"overview-{n//12+1:02}",350,3)
for n,(a,b) in enumerate(threshold_ranges,1):
    keys=[i for i in frames if a<=i/fps<b and i%5==0]
    for j in range(0,len(keys),24):
        sheet(keys[j:j+24],f"detail-{n:02}-{j//24+1:02}",280,4)
print(idx,"decoded frames",len(frames),"sampled",
      len(list(out.glob("overview-*.jpg")))+len(list(out.glob("detail-*.jpg"))),"sheets")
