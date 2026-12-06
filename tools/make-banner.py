"""Builds the README wall (assets/readme/wall.jpg) and the share banner (assets/banner.png) from the real screenshots.
Run after tools/place-shots.py: python tools/make-banner.py (needs Pillow)"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = 'C:/Users/Admin/AppData/Local/Temp/shots/'


def shot(n):
    return Image.open(SRC + n + '.png').convert('RGB')


W, H = 2400, 960
wall = Image.new('RGB', (W, H), (11, 11, 16))
d = ImageDraw.Draw(wall)
# a quiet board grid behind the prints
for x in range(0, W, 60):
    d.line([(x, 0), (x, H)], fill=(20, 20, 30), width=1)
for y in range(0, H, 60):
    d.line([(0, y), (W, y)], fill=(20, 20, 30), width=1)


def pin(im, width, x, y):
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    pad = 40
    sh = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rectangle([pad + 6, pad + 12, pad + im.width + 6, pad + im.height + 12], fill=(0, 0, 0, 150))
    sh = sh.filter(ImageFilter.GaussianBlur(14))
    wall.paste(sh, (x - pad, y - pad), sh)
    wall.paste(im, (x, y))
    ImageDraw.Draw(wall).rectangle([x, y, x + im.width - 1, y + im.height - 1], outline=(70, 66, 110), width=2)


pin(shot('map-view'), 560, 70, 70)
pin(shot('showcase-light'), 700, 90, 440)
pin(shot('showcase-dark'), 1120, 640, 110)
pin(shot('radial'), 620, 1810, 80)
pin(shot('layers-panel'), 560, 1780, 450)
wall.save(os.path.join(ROOT, 'assets/readme/wall.jpg'), quality=90, optimize=True)
shot('showcase-dark').save(os.path.join(ROOT, 'assets/banner.png'), optimize=True)
print('banner done')
