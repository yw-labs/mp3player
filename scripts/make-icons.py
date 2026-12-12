"""앱 아이콘 생성: python3 scripts/make-icons.py"""
from PIL import Image, ImageDraw
import os
OUT = os.path.join(os.path.dirname(__file__), '..', 'icons')

def draw(size, maskable=False):
    s = 4  # 슈퍼샘플링
    S = size * s
    img = Image.new('RGB', (S, S), '#1f3a5f')
    d = ImageDraw.Draw(img)
    # 세로 그라데이션
    top, bot = (37, 99, 235), (30, 58, 138)
    for y in range(S):
        t = y / S
        d.line([(0, y), (S, y)], fill=tuple(int(top[i] + (bot[i]-top[i])*t) for i in range(3)))
    pad = 0.30 if maskable else 0.22
    cx, cy, r = S/2, S/2, S*(0.5-pad)
    d.ellipse([cx-r, cy-r, cx+r, cy+r], fill=(255, 255, 255))
    tr = r*0.55
    d.polygon([(cx-tr*0.6, cy-tr), (cx-tr*0.6, cy+tr), (cx+tr*1.0, cy)], fill=(37, 99, 235))
    return img.resize((size, size), Image.LANCZOS)

for name, size, m in [('icon-192.png',192,False),('icon-512.png',512,False),
                      ('maskable-512.png',512,True),('apple-touch-icon.png',180,False),
                      ('favicon-32.png',32,False)]:
    draw(size, m).save(os.path.join(OUT, name))
print('ok')
