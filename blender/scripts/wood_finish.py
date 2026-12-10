"""Add scanned pore detail from exposed wood in the user's original photograph.
Only high-frequency luminance from unobstructed patches enters the material.
The repeat has no photographed objects, shadows, book, or rendered scene.
"""
from pathlib import Path
import cv2
import numpy as np
root=Path(__file__).resolve().parents[2]
m=root/'blender/materials'
def read(p):
    return cv2.imdecode(np.fromfile(p,np.uint8),cv2.IMREAD_COLOR)
source=read(root/'public/textures/cover.png')
base=read(m/'walnut-quartercut.jpg').astype('f')
luma=cv2.cvtColor(source,cv2.COLOR_BGR2GRAY).astype('f')
samples=[]
rng=np.random.default_rng(37)
for x,y,w,h in [(1410,580,220,105),(1380,248,248,80),(1410,430,200,86),(1320,858,290,70),(1340,650,197,65)]:
    crop=luma[y:y+h,x:x+w]
    detail=crop-cv2.GaussianBlur(crop,(0,0),4.5)
    # Preserve spatial frequency and direction of the wood fibers while discarding
    # the phase, so every recognizable shape in the source crop disappears.
    phase=np.angle(np.fft.rfft2(rng.normal(size=detail.shape)))
    grain=np.fft.irfft2(np.abs(np.fft.rfft2(np.clip(detail,-16,16)))*np.exp(1j*phase),s=detail.shape).real
    samples.append(np.clip(grain,-18,18))
rng=np.random.default_rng(37);h,w=base.shape[:2]
detail=np.zeros((h,w),'f');weights=np.zeros_like(detail)
for y in range(-48,h,48):
    for x in range(-95,w,95):
        tex=cv2.resize(samples[rng.integers(len(samples))],(192,100))
        if rng.integers(2):tex=tex[:,::-1]
        weight=(np.sin(np.pi*(np.arange(100)+.5)/100)[:,None]**2*np.sin(np.pi*(np.arange(192)+.5)/192)[None,:]**2).astype('f')
        x0=max(x,0);x1=min(x+192,w);y0=max(y,0);y1=min(y+100,h)
        sub=np.s_[y0-y:y1-y,x0-x:x1-x];dest=np.s_[y0:y1,x0:x1]
        detail[dest]+=tex[sub]*weight[sub];weights[dest]+=weight[sub]
detail/=np.maximum(.001,weights)
# Oiled medium-brown grain with a fine, irregular surface response.
warm=np.clip((base-np.array([70,101,144]))*1.50+np.array([66,96,132])+detail[:,:,None]*.94,0,255).astype('uint8')
cv2.imencode('.jpg',warm,[cv2.IMWRITE_JPEG_QUALITY,92])[1].tofile(m/'table-finish.jpg')
rough=np.uint8(np.clip(155-detail*1.15,105,202));cv2.imencode('.jpg',cv2.resize(rough,(512,308),interpolation=cv2.INTER_AREA))[1].tofile(m/'table-roughness.jpg')

