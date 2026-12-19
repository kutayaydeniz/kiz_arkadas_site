# the home-screen icon: the pink book of the cover, its round window showing the dusk and the hill, on a dusk sky
from PIL import Image, ImageDraw, ImageFilter
import os
N = 1024
def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def grad(w, h, stops):
    im = Image.new('RGB', (w, h)); d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / (h - 1)
        for k in range(len(stops) - 1):
            if stops[k][0] <= t <= stops[k + 1][0]:
                u = (t - stops[k][0]) / (stops[k + 1][0] - stops[k][0]); d.line([(0, y), (w, y)], fill=lerp(stops[k][1], stops[k + 1][1], u)); break
    return im
H = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
sky = [(0, H('#987ba6')), (0.3, H('#d690a8')), (0.6, H('#efb2a9')), (0.85, H('#f6cfaa')), (1, H('#f9e0b2'))]
im = grad(N, N, sky).convert('RGBA')
# soft shadow under the book
bx0, by0, bx1, by1 = 262, 170, 762, 870
sh = Image.new('RGBA', (N, N), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([bx0 + 10, by0 + 40, bx1 + 30, by1 + 40], 40, fill=(90, 30, 60, 110))
im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(30)))
d = ImageDraw.Draw(im)
d.rounded_rectangle([bx0 + 18, by0 + 10, bx1 + 14, by1 + 8], 34, fill=H('#fff3ea'))          # the pages' edge
book = grad(bx1 - bx0, by1 - by0, [(0, H('#f2b3bd')), (1, H('#e4919f'))]).convert('RGBA')
m = Image.new('L', book.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, book.size[0] - 1, book.size[1] - 1], 34, fill=255)
im.paste(book, (bx0, by0), m)
d.rectangle([bx0 + 22, by0, bx0 + 34, by1], fill=H('#d98494'))                                   # the spine's crease
# the round window: the same dusk with a green hill
cx, cy, r = (bx0 + bx1) // 2 + 8, by0 + 300, 176
win = grad(2 * r, 2 * r, [(0, H('#a986b4')), (0.45, H('#efb2a9')), (0.8, H('#f9e0b2')), (1, H('#f9e0b2'))]).convert('RGBA')
wd = ImageDraw.Draw(win); wd.ellipse([-r * 0.6, r * 1.45, r * 2.6, r * 2.9], fill=H('#8fb986'))
glow = Image.new('RGBA', win.size, (0, 0, 0, 0)); ImageDraw.Draw(glow).ellipse([r * 0.55, r * 1.05, r * 1.45, r * 1.85], fill=(255, 250, 225, 170))
win.alpha_composite(glow.filter(ImageFilter.GaussianBlur(24)))
wm = Image.new('L', win.size, 0); ImageDraw.Draw(wm).ellipse([0, 0, 2 * r - 1, 2 * r - 1], fill=255)
d.ellipse([cx - r - 16, cy - r - 16, cx + r + 16, cy + r + 16], fill=H('#fbe9e4'))
im.paste(win, (cx - r, cy - r), wm)
# a small heart under the window, in place of the title
hx, hy, s = cx, by0 + 600, 46
heart = [(hx, hy + s * 1.1)]
import math
for i in range(181):
    t = math.pi * 2 * i / 180
    x = 16 * math.sin(t) ** 3; y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
    heart.append((hx + x * s / 16, hy - y * s / 16))
d.polygon(heart, fill=H('#8d4a62'))
d.line([(cx - 120, by0 + 690), (cx + 120, by0 + 690)], fill=H('#b8667f'), width=6)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public')
for n in (180, 192, 512):
    im.convert('RGB').resize((n, n), Image.LANCZOS).save(os.path.join(out, 'icon-%d.png' % n), optimize=True)
print('icons ok')
