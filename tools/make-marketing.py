"""Builds the social images (assets/marketing) from the real screenshots. Same look as the app: dark board grid, hairline frames, one sharp corner.
Run after tools/place-shots.py: python tools/make-marketing.py (needs Pillow and Windows fonts)"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SH = 'C:/Users/Admin/AppData/Local/Temp/shots/'
SH2 = 'C:/Users/Admin/AppData/Local/Temp/shots2/'
OUT = os.path.join(ROOT, 'assets/marketing')
VER = 'v9.9.3'
BG = (11, 11, 16)
ACC = (164, 149, 255)
TXT = (241, 238, 255)
MUT = (143, 138, 168)


def font(name, size):
    for p in ('C:/Windows/Fonts/' + name,):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def sans(size, bold=False):
    return font('segoeuib.ttf' if bold else 'segoeui.ttf', size)


def mono(size):
    return font('consola.ttf', size)


def shot(n, d=SH):
    return Image.open(d + n + '.png').convert('RGB')


def canvas(w, h):
    im = Image.new('RGB', (w, h), BG)
    d = ImageDraw.Draw(im)
    step = max(40, w // 40)
    for x in range(0, w, step):
        d.line([(x, 0), (x, h)], fill=(19, 19, 29))
    for y in range(0, h, step):
        d.line([(0, y), (w, y)], fill=(19, 19, 29))
    return im


def place(im, pic, x, y, w):
    pic = pic.resize((w, round(pic.height * w / pic.width)), Image.LANCZOS)
    pad = 50
    sh = Image.new('RGBA', (pic.width + pad * 2, pic.height + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rectangle([pad + 8, pad + 14, pad + pic.width + 8, pad + pic.height + 14], fill=(0, 0, 0, 175))
    sh = sh.filter(ImageFilter.GaussianBlur(18))
    im.paste(sh, (x - pad, y - pad), sh)
    im.paste(pic, (x, y))
    ImageDraw.Draw(im).rectangle([x, y, x + pic.width - 1, y + pic.height - 1], outline=(86, 80, 140), width=2)
    return pic.height


def crop(name, box, d=SH):
    return shot(name, d).crop(box)


def text(im, xy, s, f, fill=TXT):
    ImageDraw.Draw(im).text(xy, s, font=f, fill=fill)


def kicker(im, x, y, s, size=26):
    text(im, (x, y), s.upper(), mono(size), ACC)


def footer(im, w, h, size):
    d = ImageDraw.Draw(im)
    d.line([(60, h - size * 3), (w - 60, h - size * 3)], fill=(60, 56, 96), width=2)
    text(im, (60, h - size * 2.4), 'Kanvaz  ' + VER, sans(int(size * 1.1), True))
    text(im, (w - 60 - size * 16, h - size * 2.3), 'Free. Open source. Offline.', mono(int(size * 0.9)), MUT)


os.makedirs(OUT, exist_ok=True)
# remove the old 9.6.0 set
for f in os.listdir(OUT):
    if f.startswith('linkedin-') and '9.6.0' in f:
        os.remove(os.path.join(OUT, f))

# ---- hero, 1200 x 627 and 4K
def hero(w, h, name):
    im = canvas(w, h)
    s = w / 1200.0
    kicker(im, int(60 * s), int(54 * s), 'Reference board for artists', int(22 * s))
    text(im, (int(60 * s), int(88 * s)), 'Kanvaz', sans(int(120 * s), True))
    text(im, (int(64 * s), int(238 * s)), 'Your references, connected.', sans(int(34 * s)), TXT)
    text(im, (int(64 * s), int(290 * s)), 'Pictures, video, 3D and notes.', sans(int(24 * s)), MUT)
    text(im, (int(64 * s), int(330 * s)), 'On your own computer.', sans(int(24 * s)), MUT)
    place(im, crop('banner-pictures', (92, 82, 1950, 1160)), int(520 * s), int(70 * s), int(620 * s))
    place(im, crop('radial', (545, 640, 960, 1070)), int(900 * s), int(330 * s), int(250 * s))
    text(im, (int(64 * s), int(h - 72 * s)), 'Free  .  Open source  .  Windows  macOS  Linux', mono(int(20 * s)), ACC)
    im.save(os.path.join(OUT, name), optimize=True)


hero(1200, 627, 'linkedin-hero-single-' + VER + '.png')
hero(3840, 2008, 'linkedin-hero-single-' + VER + '-4k.png')

# ---- carousel, 1080 x 1350
W, H = 1080, 1350


def slide(n, name, kick, title, sub, img, box=None, d=SH):
    im = canvas(W, H)
    kicker(im, 60, 70, kick)
    y = 120
    for line in title:
        text(im, (60, y), line, sans(78, True))
        y += 92
    for line in sub:
        text(im, (62, y + 10), line, sans(32), MUT)
        y += 44
    pic = crop(img, box, d) if box else shot(img, d)
    pw = W - 120
    ph = round(pic.height * pw / pic.width)
    avail = (H - 30 * 3) - (y + 20)
    place(im, pic, 60, y + 20 + max(20, (avail - ph) // 2), pw)
    footer(im, W, H, 30)
    im.save(os.path.join(OUT, 'linkedin-carousel-%d-%s-%s.png' % (n, name, VER)), optimize=True)


slide(1, 'cover', 'Kanvaz', ['Your references,', 'connected.'], ['A free reference board for', 'VFX, 3D and concept artists.'], 'banner-pictures', (92, 82, 1950, 1160))
slide(2, 'canvas', '01 Collect', ['Drop in', 'anything.'], ['Pictures, GIFs, video, 3D models,', 'PDFs and notes. Zoom forever.'], 'showcase-dark', (92, 80, 1950, 1160))
slide(3, 'mapview', '02 Connect', ['Link the ones', 'that belong together.'], ['Map View shows the board as a graph.', 'Draw a line, keep the story.'], 'map-view', (92, 80, 1950, 1160))
slide(4, 'tools', '03 Work on it', ['Rotate, crop,', 'draw, annotate.'], ['Right-click wheel, rich notes,', 'and a drawing layer over the board.'], 'scratch-board', (92, 80, 1950, 1160), SH2)
im = canvas(W, H)
kicker(im, 60, 90, 'Kanvaz ' + VER)
text(im, (60, 150), 'Free.', sans(150, True))
text(im, (60, 330), 'Open source.', sans(150, True))
text(im, (60, 510), 'Offline.', sans(150, True))
text(im, (64, 720), 'No account. No cloud. Your boards are files on your computer.', sans(32), MUT)
place(im, Image.open(os.path.join(ROOT, 'assets/icons/icon-128.png')).convert('RGB'), 60, 800, 128)
text(im, (220, 810), 'Download for Windows, macOS and Linux', sans(40, True))
text(im, (222, 868), 'github.com/p4inz-code/kanvaz', mono(32), ACC)
footer(im, W, H, 30)
im.save(os.path.join(OUT, 'linkedin-carousel-5-cta-' + VER + '.png'), optimize=True)
print('marketing done')
