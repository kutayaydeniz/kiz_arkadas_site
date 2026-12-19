import numpy as np, sys
from PIL import Image
from rembg import remove, new_session
from scipy import ndimage as ndi
ses=new_session('isnet-general-use')
for n in sys.argv[1:]:
    im=Image.open(n+'.webp').convert('RGB'); c=np.asarray(im).astype(np.float32)
    G=np.median(np.concatenate([c[:20,:20].reshape(-1,3),c[:20,-20:].reshape(-1,3)]),0)
    rb=np.asarray(remove(im,session=ses,only_mask=True)).astype(np.float32)/255
    d=np.sqrt(((c-G)**2).sum(-1))
    key=np.clip((d-8)/36,0,1)*ndi.binary_dilation(rb>0.3,iterations=60)
    a=np.maximum(np.clip((rb-0.15)/0.7,0,1), key*(rb>0.02))
    a=np.where(rb<0.9, np.minimum(a, np.maximum(key, rb*np.clip(d/25,0,1))), a)
    a=ndi.gaussian_filter(a,0.6)
    lab,nl=ndi.label(a>0.05)
    if nl>1:
        sz=ndi.sum(np.ones_like(a),lab,range(1,nl+1)); keep=np.isin(lab,np.where(sz>=60)[0]+1); a=a*keep
    af=np.maximum(a,1e-3)[...,None]
    fg=np.where(a[...,None]<0.98,(c-(1-af)*G)/af,c); fg=np.clip(fg,0,255)
    Image.fromarray(np.dstack([fg,a*255]).astype(np.uint8),'RGBA').save('L_'+n+'.png')
    ys,xs=np.where(a>0.5); print(n,'bbox',xs.min(),ys.min(),xs.max(),ys.max())
