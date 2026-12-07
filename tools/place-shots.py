"""Sizes the screenshots taken by docs/handoff-assets/cdp/capture-guide-shots.js into the guide, the README and the Home slideshow.
Run: python tools/place-shots.py   (needs Pillow)"""
import os
from PIL import Image

SRC = 'C:/Users/Admin/AppData/Local/Temp/shots/'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def load(n):
    return Image.open(SRC + n + '.png').convert('RGB')


def save_png(im, path, width=None):
    if width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(os.path.join(ROOT, path), optimize=True)


def crop_ratio(im, box, w, h):
    c = im.crop(box)
    return c.resize((w, h), Image.LANCZOS)


# guide pages
guide = {
    'showcase-dark': 1500, 'showcase-light': 1500, 'board-view': 1500, 'home': 1500, 'properties-panel': 1500,
    'layers-panel': 1500, 'task-tracker': 1500, 'command-palette': 1500, 'shortcuts': 1500, 'map-view': 1500,
}
for name, w in guide.items():
    save_png(load(name), 'docs/guide/assets/' + name + '.png', w)

settings = load('settings-window')
sw = settings.crop((300, 118, 1662, 1112))
sw.save(os.path.join(ROOT, 'docs/guide/assets/settings-window.png'), optimize=True)
sw.save(os.path.join(ROOT, 'docs/guide/assets/settings.png'), optimize=True)

# README screenshots
for src, dst in (('showcase-dark', 'screenshot-showcase-dark-v9.9.2'), ('showcase-light', 'screenshot-showcase-light-v9.9.2'),
                 ('home', 'screenshot-home-v9.9.2'), ('map-view', 'screenshot-mapview-v9.9.2'), ('task-tracker', 'screenshot-tasktracker-v9.9.2')):
    save_png(load(src), 'assets/' + dst + '.png', 1600)

# Home slideshow, 1200 x 480
dark, light, radial = load('showcase-dark'), load('showcase-light'), load('radial')
crop_board = (385, 768, 1265, 1120)
jobs = {
    's1': crop_ratio(dark, crop_board, 1200, 480),
    's2': crop_ratio(radial, (150, 470, 1450, 990), 1200, 480),
    's3': crop_ratio(settings, (308, 200, 1654, 738), 1200, 480),
    's4': crop_ratio(light, (590, 768, 1470, 1120), 1200, 480),
}
for n, im in jobs.items():
    im.save(os.path.join(ROOT, 'assets/home/' + n + '.jpg'), quality=88, optimize=True)
print('placed')


# retaken screens (docs/handoff-assets/cdp/capture-old-screens.js)
SRC2 = 'C:/Users/Admin/AppData/Local/Temp/shots2/'
for n in ('annotate', 'export', 'scratch-board', 'profiles', 'about', 'moodlock-isolated', 'moodlock-on', 'moodlock-stepping'):
    if os.path.exists(SRC2 + n + '.png'):
        save_png(Image.open(SRC2 + n + '.png').convert('RGB'), 'docs/guide/assets/' + n + '.png', 1500)
for src, dst in (('scratch-board', 'screenshot-scratchboard-v9.9.3'), ('annotate', 'screenshot-sidepanel-annotate-v9.9.3'), ('export', 'screenshot-export-v9.9.3')):
    save_png(Image.open(SRC2 + src + '.png').convert('RGB'), 'assets/' + dst + '.png', 1600)
print('retaken placed')
