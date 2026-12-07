"""Builds the README banner (assets/readme/wall.jpg) and the share image (assets/banner.png) from the real screenshots.
The banner is zoomed on purpose: big crops of the board, the wheel and Properties, so it reads at README width.
Run after tools/place-shots.py: python tools/make-banner.py (needs Pillow)"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = 'C:/Users/Admin/AppData/Local/Temp/shots/'


def shot(n):
    return Image.open(SRC + n + '.png').convert('RGB')


W, H = 2400, 1000
wall = Image.new('RGB', (W, H), (11, 11, 16))
d = ImageDraw.Draw(wall)
for x in range(0, W, 50):
    d.line([(x, 0), (x, H)], fill=(19, 19, 29), width=1)
for y in range(0, H, 50):
    d.line([(0, y), (W, y)], fill=(19, 19, 29), width=1)


def place(im, x, y, edge=(86, 80, 140)):
    pad = 46
    sh = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rectangle([pad + 8, pad + 14, pad + im.width + 8, pad + im.height + 14], fill=(0, 0, 0, 170))
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    wall.paste(sh, (x - pad, y - pad), sh)
    wall.paste(im, (x, y))
    ImageDraw.Draw(wall).rectangle([x, y, x + im.width - 1, y + im.height - 1], outline=edge, width=2)


def crop(name, box, width):
    im = shot(name).crop(box)
    return im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


# the board with the real pictures, zoomed on the cards, large on the left
place(crop('banner-pictures', (92, 82, 1950, 1160), 1480), 50, 60)
# the right-click wheel, zoomed on the wheel itself
place(crop('radial', (545, 640, 960, 1070), 520), 1580, 70)
# Properties, zoomed on the Blender-style rows
place(crop('properties-panel', (92, 90, 500, 700), 400), 1960, 330)

wall.save(os.path.join(ROOT, 'assets/readme/wall.jpg'), quality=92, optimize=True)
shot('showcase-dark').save(os.path.join(ROOT, 'assets/banner.png'), optimize=True)
print('banner done')
