import numpy as np
from PIL import Image
im = np.array(Image.open('L_ready.png')).astype(np.float32)
H, W = im.shape[:2]; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def seg(ax, ay, bx, by):
    px, py, dx, dy = xx - ax, yy - ay, bx - ax, by - ay; h = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1); return np.hypot(px - dx * h, py - dy * h)
SX, SY, SR = 350, 392, 80          # the shoulder joint: a round socket kept on the body; the arm turns about its centre, so the seam never opens
ds = np.hypot(xx - SX, yy - SY)
d = np.minimum(np.minimum(seg(SX, SY, 115, 385) - 125, seg(115, 385, 200, 190) - 78), np.hypot(xx - 222, yy - 192) - 98)
arm = ss(372, 336, xx) * ss(4, -4, d) * ss(SR - 22, SR + 4, ds) * (1 - ss(300, 330, xx) * ss(292, 276, yy))   # the sleeve keeps its own painted edge; the beard stays out
body = np.maximum(1 - ss(345, 330, xx) * ss(560, 520, yy), 1 - ss(SR - 6, SR + 14, ds))
a = im[..., 3] / 255.0
A = im.copy(); A[..., 3] = 255 * a * arm
B = im.copy(); B[..., 3] = 255 * a * np.clip(body, 0, 1)
# his other hand, open and relaxed, mirrored, parked in an empty corner of the arm layer: it replaces the snowball hand once the ball is gone
hx0, hy0, hx1, hy1 = 790, 683, 895, 822
patch = im[hy0:hy1, hx0:hx1].copy(); pa = patch[..., 3] / 255.0
py_ = np.arange(hy1 - hy0, dtype=np.float32)[:, None]; patch[..., 3] = 255 * pa * ss(0, 7, py_)      # soften where it meets the cuff
patch = patch[:, ::-1]
PX, PY = 60, 1150
A[PY:PY + patch.shape[0], PX:PX + patch.shape[1]] = patch
print('patch wrist (src)', PX + (hx1 - hx0) - (830 - hx0), PY)
for n, X in [('readyarm', A), ('ready', B)]:
    Image.fromarray(X.clip(0, 255).astype(np.uint8)).resize((652, 869), Image.LANCZOS).save('out/%s.webp' % n, 'WEBP', quality=88, exact=True)
c = Image.new('RGBA', (W, H), (40, 90, 40, 255)); bl = Image.fromarray(B.clip(0,255).astype(np.uint8)); al = Image.fromarray(A.clip(0,255).astype(np.uint8))
c.alpha_composite(bl); c1 = c.copy(); c.alpha_composite(al)
o = Image.new('RGB', (W * 2, H)); o.paste(c1.convert('RGB'), (0, 0)); o.paste(c.convert('RGB'), (W, 0)); o.resize((1086, 724)).save('armsplit.jpg')
