"""Convert time-stamped browser frames to an offline, real-time interaction recording."""
from pathlib import Path
import bisect
import json
import cv2
import numpy as np
root=Path(__file__).resolve().parents[1]/'review'
source=root.parent/'.runtime/capture'
frames=json.loads((source/'timing.json').read_text())
times=[f['time']-frames[0]['time'] for f in frames]
def decode(i):
    return cv2.imdecode(np.fromfile(source/frames[i]['file'],dtype=np.uint8),cv2.IMREAD_COLOR)
h,w=decode(0).shape[:2]
output=root/'walkthrough.webm'
writer=cv2.VideoWriter(str(output),cv2.VideoWriter_fourcc(*'VP80'),20,(w//2*2,h//2*2))
if not writer.isOpened():raise RuntimeError('VP8 encoder unavailable')
last=-1
for t in np.arange(0,times[-1],.05):
    i=max(0,bisect.bisect_right(times,t)-1)
    if i!=last:im=decode(i);last=i
    writer.write(im[:h//2*2,:w//2*2])
writer.release()
cap=cv2.VideoCapture(str(output))
assert cap.isOpened() and cap.read()[0]
print(output.name,round(cap.get(cv2.CAP_PROP_FRAME_COUNT)/20,2),'seconds',output.stat().st_size,'bytes')
cap.release()
