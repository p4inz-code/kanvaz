"""Kanvaz promo compositor.

Takes the clean plates recorded by docs/handoff-assets/cdp/capture-plates.js and builds the film one frame at a time:
a virtual camera that pushes and pans over the plates, the cursor drawn from the logged pointer track, crop-mark callouts,
hairline wipes, burned-in captions and the end card. Everything eases with the settle curve.

Usage: python tools/promo/render.py <cut> <format> [--preview]
  cut:    tour45 | promo30 | loop15 | story1 | story2
  format: 16x9 | 1x1 | 4x5 | 9x16
Writes frames to Temp/promo-render/<cut>-<format>/ and a silent video next to them, then tools/promo/audio.py adds sound.
"""
import json, bisect, math, os, sys, subprocess
from PIL import Image, ImageDraw, ImageFont, ImageFilter

TMP = 'C:/Users/Admin/AppData/Local/Temp/'
PLATES = TMP + 'plates/'
FPS = 30
BEAT = 60.0 / 128.0          # 128 BPM, measured from the track
BAR = BEAT * 4

INK = (11, 11, 16)
PANEL = (20, 19, 28)
HAIR = (67, 61, 104)
ACC = (164, 149, 255)
TXT = (241, 238, 255)
MUT = (143, 138, 168)
GRID = (19, 19, 29)

FONT_DIR = 'C:/Windows/Fonts/'


def F(name, size):
    return ImageFont.truetype(FONT_DIR + name, int(size))


DISPLAY = 'segoeuib.ttf'
SANS = 'segoeui.ttf'
LIGHT = 'segoeuisl.ttf'
MONO = 'consola.ttf'


# ---------------------------------------------------------------- easing
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def settle(t):          # fast start, soft stop
    t = clamp(t)
    return 1 - (1 - t) ** 3


def inout(t):
    t = clamp(t)
    return 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2


def lerp(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------- plates and the pointer track
class Plates:
    def __init__(self):
        self.tr = json.load(open(PLATES + 'track.json'))
        self.fr = self.tr['frames']
        self.ts = [f['t'] for f in self.fr]
        self.t0 = self.ts[0]
        self.marks = {m['name']: m['t'] - self.t0 for m in self.tr['markers']}
        self.ev = [(e['t'] - self.t0, e) for e in self.tr['events']]
        self.evt = [e[0] for e in self.ev]
        self.cache = {}
        self.vw, self.vh = self.tr['viewport']
        im = Image.open(PLATES + 'frames/' + self.fr[5]['f'])
        self.pw, self.ph = im.size
        self.k = self.pw / float(self.vw)      # css px to plate px

    def img(self, t):
        i = bisect.bisect_right(self.ts, t + self.t0) - 1
        i = max(0, min(i, len(self.fr) - 1))
        if i not in self.cache:
            if len(self.cache) > 24:
                self.cache.pop(next(iter(self.cache)))
            self.cache[i] = Image.open(PLATES + 'frames/' + self.fr[i]['f']).convert('RGB')
        return self.cache[i]

    def pointer(self, t):
        i = bisect.bisect_right(self.evt, t) - 1
        if i < 0:
            return None
        e = self.ev[i][1]
        return e['x'], e['y'], e['buttons']

    def last_down(self, t, within):
        """seconds since the last mouse press or release, if recent"""
        i = bisect.bisect_right(self.evt, t) - 1
        while i >= 0 and t - self.evt[i] <= within:
            if self.ev[i][1]['type'] in ('mousePressed', 'mouseReleased'):
                return t - self.evt[i], self.ev[i][1]['type'], self.ev[i][1]['x'], self.ev[i][1]['y']
            i -= 1
        return None


P = None


# ---------------------------------------------------------------- formats
class Fmt:
    def __init__(self, name):
        self.name = name
        self.W, self.H = {'16x9': (1920, 1080), '1x1': (1080, 1080), '4x5': (1080, 1350), '9x16': (1080, 1920)}[name]
        self.full = name == '16x9'
        self.set_aspect(1.2)

    def set_aspect(self, a):
        """the window that shows the plate: full frame for 16:9, a framed print under the headline for the others"""
        if self.full:
            self.win = (0, 0, self.W, self.H)
            self.aspect = self.W / float(self.H)
            return
        ww = self.W - 96
        wh = int(ww / a)
        cy = {'9x16': 1010, '4x5': 800, '1x1': 700}[self.name]
        self.win = (48, int(cy - wh / 2), ww, wh)
        self.aspect = ww / float(wh)


# ---------------------------------------------------------------- shot description
class Cam:
    """keyframes: [(t, fx, fy, zoom)] with focus in css px of the plate and zoom 1 = the full plate height"""

    def __init__(self, keys):
        self.keys = keys

    def at(self, t):
        k = self.keys
        if t <= k[0][0]:
            return k[0][1:]
        for a, b in zip(k, k[1:]):
            if t <= b[0]:
                u = inout((t - a[0]) / max(1e-6, b[0] - a[0]))
                return tuple(lerp(a[i], b[i], u) for i in (1, 2, 3))
        return k[-1][1:]


class Shot:
    def __init__(self, start, dur, plate_t, speed=1.0, cam=None, warp=None, kind='plate', fn=None, name=''):
        self.start, self.dur, self.plate_t, self.speed = start, dur, plate_t, speed
        self.cam = cam or Cam([(0, P.vw / 2, P.vh / 2, 1.0)])
        self.warp = warp
        self.kind, self.fn, self.name = kind, fn, name
        self.vasp = 1.2
        self.ops = []         # overlays: (kind, t_in, t_out, args)

    def plate_time(self, t):
        if self.warp:
            w = self.warp
            if t <= w[0][0]:
                return w[0][1]
            for a, b in zip(w, w[1:]):
                if t <= b[0]:
                    return lerp(a[1], b[1], (t - a[0]) / max(1e-6, b[0] - a[0]))
            return w[-1][1]
        return self.plate_t + t * self.speed


# ---------------------------------------------------------------- drawing helpers
def grid_bg(W, H, step=60):
    im = Image.new('RGB', (W, H), INK)
    d = ImageDraw.Draw(im)
    for x in range(0, W, step):
        d.line([(x, 0), (x, H)], fill=GRID)
    for y in range(0, H, step):
        d.line([(0, y), (W, y)], fill=GRID)
    return im


_grid_cache = {}


def bg(W, H):
    if (W, H) not in _grid_cache:
        _grid_cache[(W, H)] = grid_bg(W, H)
    return _grid_cache[(W, H)].copy()


def cam_crop(plate, fx, fy, zoom, aspect, out_w, out_h):
    """crop the plate around (fx, fy) css px, view height = plate height / zoom"""
    vh = P.vh / zoom
    vw = vh * aspect
    x0 = fx - vw / 2
    y0 = fy - vh / 2
    x0 = clamp(x0, 0, max(0, P.vw - vw))
    y0 = clamp(y0, 0, max(0, P.vh - vh))
    k = P.k
    box = (x0 * k, y0 * k, (x0 + vw) * k, (y0 + vh) * k)
    out = plate.crop(tuple(int(round(v)) for v in box)).resize((out_w, out_h), Image.LANCZOS)
    return out, (x0, y0, vw, vh)


def to_screen(view, px, py, win):
    x0, y0, vw, vh = view
    return win[0] + (px - x0) / vw * win[2], win[1] + (py - y0) / vh * win[3]


def draw_cursor(draw, x, y, press, scale):
    s = scale
    pts = [(0, 0), (0, 21), (5, 16.5), (8.8, 24.5), (12, 23), (8.2, 15.2), (15, 15.2)]
    sh = [(x + (px + 1.5) * s, y + (py + 2.5) * s) for px, py in pts]
    draw.polygon(sh, fill=(0, 0, 0, 90))
    poly = [(x + px * s, y + py * s) for px, py in pts]
    draw.polygon(poly, fill=(255, 255, 255, 255), outline=(10, 10, 14, 255))


def draw_ticks(draw, cx, cy, r, color, w):
    """four crop marks around a point, used for clicks and callouts"""
    L = r * 0.55
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = cx + sx * r, cy + sy * r
            draw.line([(x, y), (x - sx * L, y)], fill=color, width=w)
            draw.line([(x, y), (x, y - sy * L)], fill=color, width=w)


def brackets(draw, rect, color, w, grow=0.0):
    l, t, r, b = rect
    g = grow
    l, t, r, b = l - g, t - g, r + g, b + g
    L = min(34, (r - l) * 0.28, (b - t) * 0.28)
    for (x, y, sx, sy) in ((l, t, 1, 1), (r, t, -1, 1), (l, b, 1, -1), (r, b, -1, -1)):
        draw.line([(x, y), (x + sx * L, y)], fill=color, width=w)
        draw.line([(x, y), (x, y + sy * L)], fill=color, width=w)


def text_w(font, s):
    return font.getlength(s)


def wipe_mask(w, h, p, from_left=True):
    m = Image.new('L', (w, h), 0)
    x = int(w * clamp(p))
    if x > 0:
        ImageDraw.Draw(m).rectangle([0, 0, x, h], fill=255) if from_left else ImageDraw.Draw(m).rectangle([w - x, 0, w, h], fill=255)
    return m


def block_layer(fmt, kicker, lines, sub, size_scale=1.0):
    """headline block: kicker, one to three lines, optional sub line. Returns an RGBA image and its anchor."""
    if fmt.full:
        ks, hs, ss = 24, 84, 34
    else:
        ks, hs, ss = 34, 112, 44
    ks, hs, ss = int(ks * size_scale), int(hs * size_scale), int(ss * size_scale)
    if not fmt.full:
        limit = fmt.W - 96 - int(hs * 0.56)
        while hs > 56 and max(F(DISPLAY, hs).getlength(l) for l in lines) > limit:
            hs -= 4
    fk, fh, fs = F(MONO, ks), F(DISPLAY, hs), F(SANS, ss)
    pad = int(hs * 0.28)
    wmax = max([text_w(fh, l) for l in lines] + [text_w(fk, kicker.upper()) * 1.28] + ([text_w(fs, sub)] if sub else [0]))
    w = int(wmax + pad * 2)
    h = int(pad * 0.6 + ks * 1.3 + 8 + len(lines) * hs * 1.12 + (ss * 1.5 if sub else 0) + pad * 0.7)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w - 1, h - 1], fill=PANEL + (238,), outline=HAIR + (255,), width=2)
    y = int(pad * 0.6)
    # tracked kicker
    x = pad
    for ch in kicker.upper():
        d.text((x, y), ch, font=fk, fill=ACC)
        x += fk.getlength(ch) + ks * 0.28
    y += int(ks * 1.3) + 8
    for l in lines:
        d.text((pad, y - hs * 0.06), l, font=fh, fill=TXT)
        y += int(hs * 1.12)
    if sub:
        d.text((pad, y), sub, font=fs, fill=MUT)
    return im


def paste_wipe(base, layer, x, y, p, slide=26):
    """reveal a layer by wiping from the left with a small settle slide"""
    if p <= 0:
        return
    e = settle(p)
    off = int((1 - e) * -slide)
    w, h = layer.size
    mask = wipe_mask(w, h, e)
    a = layer.split()[3]
    from PIL import ImageChops
    mask = ImageChops.multiply(mask, a)
    base.paste(layer.convert('RGB'), (int(x + off), int(y)), mask)


# ---------------------------------------------------------------- one frame
def render_plate_shot(shot, t, fmt):
    pt = shot.plate_time(t)
    plate = P.img(pt)
    fx, fy, z = shot.cam.at(t)
    # slow drift on holds so nothing is ever dead still
    drift = 1.0 + 0.012 * (t / max(0.5, shot.dur))
    z = z * drift
    w, h = fmt.win[2], fmt.win[3]
    crop, view = cam_crop(plate, fx, fy, z, fmt.aspect, w, h)
    frame = bg(fmt.W, fmt.H) if not fmt.full else Image.new('RGB', (fmt.W, fmt.H), INK)
    frame.paste(crop, (fmt.win[0], fmt.win[1]))
    if not fmt.full:
        d = ImageDraw.Draw(frame)
        d.rectangle([fmt.win[0], fmt.win[1], fmt.win[0] + w - 1, fmt.win[1] + h - 1], outline=HAIR, width=3)
    return frame, view, pt


def overlay_cursor(frame, view, pt, fmt, scale_hint):
    pos = P.pointer(pt)
    if not pos:
        return
    x, y, buttons = pos
    sx, sy = to_screen(view, x, y, fmt.win)
    if not (fmt.win[0] - 20 <= sx <= fmt.win[0] + fmt.win[2] + 20 and fmt.win[1] - 20 <= sy <= fmt.win[1] + fmt.win[3] + 20):
        return
    layer = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    ld = P.last_down(pt, 0.42)
    if ld:
        age, typ, lx, ly = ld
        cx, cy = to_screen(view, lx, ly, fmt.win)
        u = settle(age / 0.42)
        r = lerp(34, 12, u) * scale_hint
        a = int(255 * (1 - u))
        draw_ticks(d, cx, cy, r, ACC + (a,), max(2, int(3 * scale_hint)))
    draw_cursor(d, sx, sy, buttons, scale_hint * 1.25)
    frame.paste(layer, (0, 0), layer)


def draw_callout(frame, view, fmt, rect_css, label, t_rel, t_in, t_out, side='right', scale_hint=1.0):
    """crop-mark brackets around a control and a leader line to a label"""
    if t_rel < t_in or t_rel > t_out:
        return
    p_in = settle((t_rel - t_in) / 0.35)
    p_out = 1 - settle((t_rel - (t_out - 0.25)) / 0.25) if t_rel > t_out - 0.25 else 1
    p = min(p_in, p_out)
    if p <= 0:
        return
    l, t, r, b = rect_css
    a = to_screen(view, l, t, fmt.win)
    c = to_screen(view, r, b, fmt.win)
    box = (a[0], a[1], c[0], c[1])
    layer = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    s = scale_hint
    brackets(d, box, ACC + (255,), max(3, int(4 * s)), grow=(1 - p) * 24 * s)
    fl = F(DISPLAY if fmt.full else DISPLAY, 34 * s)
    fk = F(MONO, 20 * s)
    tw = text_w(fl, label)
    lw, lh = int(tw + 44 * s), int(60 * s)
    # label placed to the side of the box
    cxm = (box[0] + box[2]) / 2
    if side == 'right':
        lx, ly = box[2] + 70 * s, (box[1] + box[3]) / 2 - lh / 2
        ax, ay = box[2], (box[1] + box[3]) / 2
    elif side == 'left':
        lx, ly = box[0] - 70 * s - lw, (box[1] + box[3]) / 2 - lh / 2
        ax, ay = box[0], (box[1] + box[3]) / 2
    elif side == 'below':
        lx, ly = cxm - lw / 2, box[3] + 60 * s
        ax, ay = cxm, box[3]
    else:
        lx, ly = cxm - lw / 2, box[1] - 60 * s - lh
        ax, ay = cxm, box[1]
    W, H = frame.size
    lx = clamp(lx, 24, W - lw - 24)
    ly = clamp(ly, 24, H - lh - 24)
    # leader grows from the anchor to the label edge
    ex = lx if side == 'right' else (lx + lw if side == 'left' else cxm)
    ey = ly + lh / 2 if side in ('right', 'left') else (ly if side == 'below' else ly + lh)
    px = lerp(ax, ex, p)
    py = lerp(ay, ey, p)
    d.line([(ax, ay), (px, py)], fill=ACC + (255,), width=max(2, int(3 * s)))
    if p > 0.6:
        q = settle((p - 0.6) / 0.4)
        lab = Image.new('RGBA', (lw, lh), (0, 0, 0, 0))
        ld = ImageDraw.Draw(lab)
        ld.rectangle([0, 0, lw - 1, lh - 1], fill=PANEL + (240,), outline=ACC + (255,), width=max(2, int(2 * s)))
        ld.text((22 * s, lh * 0.5 - 21 * s), label, font=fl, fill=TXT)
        mask = wipe_mask(lw, lh, q)
        from PIL import ImageChops
        mask = ImageChops.multiply(mask, lab.split()[3])
        layer.paste(lab, (int(lx), int(ly)), mask)
    frame.paste(layer, (0, 0), layer)


# ---------------------------------------------------------------- end card
def render_endcard(fmt, t, dur):
    W, H = fmt.W, fmt.H
    frame = bg(W, H)
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    logo = Image.open('F:/OBL/Kanvaz/assets/icons/icon-128.png').convert('RGBA')
    big = fmt.full
    k = 1.0 if H >= 1900 or big else (H / 1920.0) * 1.28
    ls = int((120 if big else 150) * k)
    cx = 130 if big else 90
    top = H * 0.2 if big else (330 * k if H >= 1900 else H * 0.07)
    # logo settles in on beat 1
    p0 = settle(t / 0.5)
    lg = logo.resize((ls, ls), Image.LANCZOS)
    layer.paste(lg, (int(cx), int(top + (1 - p0) * 30)), lg.split()[3].point(lambda v: int(v * p0)))
    f1 = F(DISPLAY, int((150 if big else 170) * k))
    p1 = settle((t - BEAT * 0.5) / 0.5)
    tx = cx + (ls + 40 if big else 0)
    ty = top + (0 if big else ls + 20)
    wm = Image.new('RGBA', (int(text_w(f1, 'Kanvaz') + 20), int(f1.size * 1.3)), (0, 0, 0, 0))
    ImageDraw.Draw(wm).text((0, 0), 'Kanvaz', font=f1, fill=TXT)
    mask = wipe_mask(wm.size[0], wm.size[1], p1)
    layer.paste(wm, (int(tx), int(ty - 10)), mask)
    # three words, one per beat
    fw = F(DISPLAY, int((70 if big else 92) * k))
    words = ['Free.', 'Open source.', 'Offline.']
    y = ty + (f1.size * 1.35)
    for i, w in enumerate(words):
        p = settle((t - BEAT * (2 + i)) / 0.4)
        if p <= 0:
            continue
        im = Image.new('RGBA', (int(text_w(fw, w) + 20), int(fw.size * 1.3)), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((0, 0), w, font=fw, fill=ACC if i == 1 else TXT)
        layer.paste(im, (int(tx + (1 - p) * -30), int(y)), wipe_mask(im.size[0], im.size[1], p))
        y += fw.size * 1.12
    # platforms and link
    fs = F(SANS, int((36 if big else 44) * k))
    fm = F(MONO, int((28 if big else 34) * k))
    p = settle((t - BEAT * 5.2) / 0.5)
    if p > 0:
        s1 = 'Windows   macOS   Linux'
        im = Image.new('RGBA', (int(text_w(fs, s1) + 20), int(fs.size * 1.4)), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((0, 0), s1, font=fs, fill=MUT)
        layer.paste(im, (int(tx), int(y + 24)), wipe_mask(im.size[0], im.size[1], p))
    p = settle((t - BEAT * 6.2) / 0.5)
    if p > 0:
        s2 = 'github.com/p4inz-code/kanvaz'
        bw, bh = int(text_w(fm, s2) + 56), int(fm.size * 2.2)
        im = Image.new('RGBA', (bw, bh), (0, 0, 0, 0))
        di = ImageDraw.Draw(im)
        di.rectangle([0, 0, bw - 1, bh - 1], fill=PANEL + (255,), outline=ACC + (255,), width=3)
        di.text((28, bh / 2 - fm.size * 0.7), s2, font=fm, fill=TXT)
        layer.paste(im, (int(tx), int(y + 24 + fs.size * 1.9)), wipe_mask(bw, bh, p))
    p = settle((t - BEAT * 7.0) / 0.5)
    if p > 0:
        fa = F(MONO, int((24 if big else 30) * k))
        s3 = 'Star it on GitHub, it helps other artists find it.'
        im = Image.new('RGBA', (int(text_w(fa, s3) + 20), int(fa.size * 1.5)), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((0, 0), s3, font=fa, fill=MUT)
        layer.paste(im, (int(tx), int(y + 24 + fs.size * 1.9 + fm.size * 2.2 + 26)), wipe_mask(im.size[0], im.size[1], p))
    # a pinned still of the real board
    try:
        gl, gt, gr, gb = P.grid_box
        still = P.img(P.marks['fill-end'] + 0.4)
        k = P.k
        crop = still.crop((int((gl - 40) * k), int((gt - 40) * k), int((gr + 40) * k), int((gb + 40) * k)))
        pw = int(W * 0.46) if big else 760
        if not big and H < 1900:
            raise ValueError('no room')
        crop = crop.resize((pw, int(pw * crop.height / crop.width)), Image.LANCZOS)
        p = settle((t - BEAT * 1.0) / 0.6)
        if p > 0:
            px = W - pw - 130 if big else 90
            py = int(H * 0.30) if big else int(1290)
            lay = Image.new('RGBA', (pw + 8, crop.height + 8), (0, 0, 0, 0))
            lay.paste(crop.convert('RGBA'), (0, 0))
            ImageDraw.Draw(lay).rectangle([0, 0, pw - 1, crop.height - 1], outline=HAIR + (255,), width=3)
            mask = wipe_mask(lay.size[0], lay.size[1], p, from_left=False)
            layer.paste(lay, (int(px + (1 - p) * 40), int(py)), mask)
    except Exception:
        pass
    p = settle((t - BEAT * 8.0) / 0.5)
    if p > 0:
        fc = F(MONO, int((22 if big else 28) * k))
        s4 = 'Atharva Patil | P4inz'
        im = Image.new('RGBA', (int(text_w(fc, s4) + 20), int(fc.size * 1.5)), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((0, 0), s4, font=fc, fill=MUT)
        layer.paste(im, (int(cx), int(H - 120 if big else (H - 330 if H >= 1900 else H - 70))), wipe_mask(im.size[0], im.size[1], p))
    # crop marks in the corners, one sharp frame
    m = 48
    for (x, y2, sx, sy) in ((m, m, 1, 1), (W - m, m, -1, 1), (m, H - m, 1, -1), (W - m, H - m, -1, -1)):
        d.line([(x, y2), (x + sx * 36, y2)], fill=HAIR + (255,), width=3)
        d.line([(x, y2), (x, y2 + sy * 36)], fill=HAIR + (255,), width=3)
    frame.paste(layer, (0, 0), layer)
    return frame


# ---------------------------------------------------------------- timeline
def shots_lib(fmt):
    """The 45 second tour, 24 bars. Plate times come from the markers."""
    m = P.marks
    vw, vh = P.vw, P.vh
    S = []
    B = BAR

    # S1 hook, bars 1-2: the board fills on eight beats
    cards = [P.tr['rects']['card%d' % i]['r'] for i in range(8)]
    gl = min(c['l'] for c in cards); gt = min(c['t'] for c in cards)
    gr = max(c['l'] + c['w'] for c in cards); gb = max(c['t'] + c['h'] for c in cards)
    gcx, gcy = (gl + gr) / 2, (gt + gb) / 2
    gz = min(vw / ((gr - gl) * 1.18), vh / ((gb - gt) * 1.45))
    P.grid_box = (gl, gt, gr, gb)
    warp = [(k * BEAT, m['pic%d' % k] + 0.03) for k in range(8)] + [(2 * B, m['fill-end'] + 0.1)]
    s = Shot(0, 2 * B, 0, warp=warp, cam=Cam([(0, gcx, gcy + 20, gz * 0.94), (2 * B, gcx, gcy, gz * 1.02)]))
    s.ops = [('head', 0.0, 2 * B + 0.1, 'Collect', ['All your references.', 'One board.'], None)]
    S.append(s)

    # S2 wheel, bars 3-4
    wp = m['wheel-start']
    s = Shot(2 * B, 2 * B, wp, warp=[(0, wp + 0.1), (0.9, wp + 1.5), (2 * B, wp + 6.6)],
             cam=Cam([(0, gcx, gcy, gz * 1.02), (1.0, 553, 560, 1.95), (2 * B, 553, 560, 2.02)]))
    s.ops = [('head', 0.1, 2 * B, 'Right-click wheel', ['Everything a flick away.'], None),
             ('call_wheel', 1.1, 2 * B - 0.1, 'Every slot is yours to change')]
    S.append(s)

    # S3 rotate, bars 5-6
    rp = m['rotate-start']
    s = Shot(4 * B, 2 * B, rp, warp=[(0, rp + 0.2), (1.0, rp + 1.5), (2 * B, rp + 6.4)],
             cam=Cam([(0, gcx, gcy, gz * 1.02), (1.2, 560, 395, 2.0), (2 * B, 560, 395, 2.05)]))
    s.ops = [('head', 0.1, 2 * B, 'Rotate', ['Grab any corner.'], 'Shift snaps to 15 degrees.'),
             ('call_corner', 1.1, 2 * B - 0.1, 'Turn it')]
    S.append(s)

    # S4 notes, bars 7-8
    np_ = m['notes-start']
    s = Shot(6 * B, 2 * B, np_, warp=[(0, np_ + 0.3), (0.9, np_ + 2.3), (2 * B, np_ + 5.7)],
             cam=Cam([(0, gcx, gcy, gz * 1.02), (1.2, 1000, 300, 2.2), (2 * B, 1000, 300, 2.25)]))
    s.ops = [('head', 0.1, 2 * B, 'Rich text', ['Nothing to learn.'], 'Double-click a word.'),
             ('call_bar', 2.2, 2 * B - 0.1, 'Text bar')]
    S.append(s)

    # S5 map, bars 9-10
    mp = m['map-start']
    s = Shot(8 * B, 2 * B, mp, warp=[(0, mp + 1.2), (1.2, mp + 3.3), (2 * B, mp + 5.2)],
             cam=Cam([(0, vw * 0.5, vh * 0.5, 1.05), (2 * B, vw * 0.5, vh * 0.5, 1.15)]))
    s.ops = [('head', 0.1, 2 * B, 'Map View', ['Link what belongs together.'], None)]
    S.append(s)

    # S6 PureRef, bars 11-14
    s = Shot(10 * B, 4 * B, 0,
             warp=[(0, m['pur-drop'] - 0.7), (0.8, m['pur-drop'] - 0.02), (0.95, m['pur-landed'] + 0.02), (3.0, m['pur-landed'] + 2.6),
                   (3.15, m['pur-push']), (6.3, m['pur-end'] - 0.6), (4 * B, m['pur-end'] + 0.2)],
             cam=Cam([(0, vw * 0.5, vh * 0.5, 1.0), (4 * B, vw * 0.5, vh * 0.5, 1.07)]))
    s.ops = [('head', 0.1, 2.9, 'Import', ['Coming from PureRef?'], None),
             ('call_cards', 1.15, 3.1),
             ('head', 3.2, 4 * B, 'Import', ['Your pictures stay', 'where you put them.'], None)]
    S.append(s)

    # S7 focus, contrast, light, bars 15-18 (one bar each, last bar is dark again)
    tb = m['tab-start']
    s = Shot(14 * B, B, tb, warp=[(0, tb + 0.5), (B, tb + 2.6)], cam=Cam([(0, vw * 0.5, vh * 0.5, 1.0), (B, vw * 0.5, vh * 0.5, 1.06)]))
    s.ops = [('word', 0.0, B, 'Focus')]
    S.append(s)
    cb = m['contrast-start']
    s = Shot(15 * B, B, cb, warp=[(0, cb + 0.3), (B, cb + 1.9)], cam=Cam([(0, vw * 0.5, vh * 0.5, 1.0), (B, vw * 0.5, vh * 0.5, 1.06)]))
    s.ops = [('word', 0.0, B, 'Contrast')]
    S.append(s)
    lb = m['light-start']
    s = Shot(16 * B, B, lb, warp=[(0, lb + 0.3), (B, lb + 1.9)], cam=Cam([(0, vw * 0.5, vh * 0.5, 1.0), (B, vw * 0.5, vh * 0.5, 1.06)]))
    s.ops = [('word', 0.0, B, 'Light')]
    S.append(s)
    s = Shot(17 * B, B, lb + 2.3, speed=0.9, cam=Cam([(0, vw * 0.5, vh * 0.5, 1.06), (B, vw * 0.5, vh * 0.5, 1.12)]))
    s.ops = [('word', 0.0, B, 'Yours')]
    S.append(s)

    # S8 home and templates, bars 19-20
    hp = m['home-start']
    s = Shot(18 * B, 2 * B, hp, warp=[(0, hp + 0.3), (1.2, hp + 2.3), (2 * B, hp + 5.4)],
             cam=Cam([(0, vw * 0.5, vh * 0.5, 1.2), (2 * B, vw * 0.5, vh * 0.5, 1.5)]))
    s.ops = [('head', 0.1, 2 * B, 'Templates', ['21 places to start.'], None)]
    S.append(s)

    # S9 end card, bars 21-24
    S.append(Shot(20 * B, 4 * B, 0, kind='end'))
    names = ['hook', 'wheel', 'rotate', 'notes', 'map', 'import', 'focus', 'contrast', 'light', 'yours', 'home', 'end']
    for n, sh in zip(names, S):
        sh.name = n
        if n in ('hook', 'map', 'import', 'focus', 'contrast', 'light', 'yours'):
            sh.vasp = 16 / 9.0
        if n == 'home':
            sh.vasp = 1.5
    return dict(zip(names, S))


# ---------------------------------------------------------------- render a shot at time t (absolute)
def rect_css(cx, cy, w, h):
    return (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)


def render_shot_frame(shot, t_abs, fmt):
    t = t_abs - shot.start
    fmt.set_aspect(1.2 if fmt.full else shot.vasp)
    if shot.kind == 'end':
        return render_endcard(fmt, t, shot.dur)
    frame, view, pt = render_plate_shot(shot, t, fmt)
    s = fmt.W / 1920.0 if fmt.full else 1.0
    sc = 1.0 if fmt.full else 1.15
    overlay_cursor(frame, view, pt, fmt, 1.0 * (1.0 if fmt.full else 1.0) * (fmt.win[2] / view[2]) / 2.2)
    for op in shot.ops:
        kind, t_in, t_out = op[0], op[1], op[2]
        if kind == 'head' and t_in <= t <= t_out:
            layer = block_layer(fmt, op[3], op[4], op[5])
            pin = clamp((t - t_in) / 0.45)
            pout = clamp((t_out - t) / 0.25) if t > t_out - 0.25 else 1.0
            p = min(pin, 1.0) if pout >= 1 else pout
            if fmt.full:
                x, y = 96, fmt.H - layer.size[1] - 96
            else:
                x, y = 48, fmt.win[1] - layer.size[1] - 26
                y = max(y, 270 if fmt.name == '9x16' else 30)
            if p > 0:
                paste_wipe(frame, layer, x, y, p)
        elif kind == 'word' and t_in <= t <= t_out:
            f = F(DISPLAY, 150 if fmt.full else 180)
            w = op[3]
            tw = text_w(f, w)
            lay = Image.new('RGBA', (int(tw + 40), int(f.size * 1.3)), (0, 0, 0, 0))
            d = ImageDraw.Draw(lay)
            d.rectangle([0, 0, lay.size[0] - 1, lay.size[1] - 1], fill=PANEL + (232,), outline=HAIR + (255,), width=2)
            d.text((20, 0), w, font=f, fill=TXT)
            p = settle((t - t_in) / 0.3)
            x = 96 if fmt.full else 48
            y = fmt.H - lay.size[1] - 96 if fmt.full else fmt.win[1] - lay.size[1] - 24
            paste_wipe(frame, lay, x, y, p)
        elif kind == 'call_wheel':
            pr = [e for tt, e in P.ev if e['type'] == 'mousePressed' and e['button'] == 'right']
            if pr and t_in <= t <= t_out:
                e = pr[0]
                draw_callout(frame, view, fmt, rect_css(e['x'], e['y'], 230, 230), op[3], t, t_in, t_out, 'right', 0.62 * (fmt.win[2] / view[2]) / 1.2)
        elif kind == 'call_cards' and t_in <= t <= t_out:
            rr = P.tr['rects']['purfit']['r']
            layer = Image.new('RGBA', frame.size, (0, 0, 0, 0))
            dd = ImageDraw.Draw(layer)
            for i, c in enumerate(rr):
                p = settle((t - t_in - i * 0.14) / 0.3)
                p2 = 1 - settle((t - (t_out - 0.25)) / 0.25) if t > t_out - 0.25 else 1
                p = min(p, p2)
                if p <= 0:
                    continue
                a = to_screen(view, c['l'], c['t'], fmt.win)
                b = to_screen(view, c['l'] + c['w'], c['t'] + c['h'], fmt.win)
                brackets(dd, (a[0], a[1], b[0], b[1]), ACC + (255,), 4, grow=(1 - p) * 26 + 8)
                if p > 0.6 and i < len(PUR_NAMES):
                    fl = F(MONO, 22 if fmt.full else 24)
                    lab = PUR_NAMES[i]
                    lw = text_w(fl, lab)
                    lx = clamp((a[0] + b[0]) / 2 - lw / 2, 12, frame.size[0] - lw - 12)
                    ly = min(b[1] + 14, frame.size[1] - 40)
                    if fmt.full and ly > frame.size[1] * 0.62 and lx < frame.size[0] * 0.5:
                        ly = max(12, a[1] - fl.size - 22)
                    dd.rectangle([lx - 8, ly - 4, lx + lw + 8, ly + fl.size + 6], fill=PANEL + (235,), outline=HAIR + (255,), width=2)
                    dd.text((lx, ly), lab, font=fl, fill=TXT)
            frame.paste(layer, (0, 0), layer)
        elif kind == 'call_corner' and t_in <= t <= t_out:
            c = P.tr['rects']['corner']['r']
            draw_callout(frame, view, fmt, rect_css(c['x'], c['y'], 70, 70), op[3], t, t_in, t_out, 'right', 0.62 * (fmt.win[2] / view[2]) / 1.2)
        elif kind == 'call_bar' and t_in <= t <= t_out:
            b = P.tr['rects'].get('bar', {}).get('r')
            if b:
                draw_callout(frame, view, fmt, (b['l'], b['t'], b['l'] + b['w'], b['t'] + b['h']), op[3], t, t_in, t_out, 'below', 0.62 * (fmt.win[2] / view[2]) / 1.2)
    if fmt.name in ('9x16', '4x5') and shot.kind != 'end':
        d = ImageDraw.Draw(frame)
        fm = F(MONO, 30)
        txt = 'KANVAZ   FREE  .  OPEN SOURCE  .  OFFLINE'
        yy = fmt.H - (350 if fmt.name == '9x16' else 80)
        d.text((60, yy), txt, font=fm, fill=MUT)
    return frame


def render_cut(shots, fmt, total, out_dir, preview=False, wipes=True):
    os.makedirs(out_dir, exist_ok=True)
    for f in os.listdir(out_dir):
        if f.endswith('.jpg') or f.endswith('.png'):
            os.remove(os.path.join(out_dir, f))
    n = int(round(total * FPS))
    scale = 0.5 if preview else 1.0
    WIPE = 0.28
    for i in range(n):
        t = i / float(FPS)
        # which shot
        idx = max([k for k, s in enumerate(shots) if s.start <= t + 1e-6] or [0])
        sh = shots[idx]
        frame = render_shot_frame(sh, t, fmt)
        # wipe into the next shot in the last WIPE seconds
        if wipes and idx + 1 < len(shots):
            nxt = shots[idx + 1]
            tt = t - (nxt.start - WIPE)
            if tt >= 0:
                nframe = render_shot_frame(nxt, max(t, nxt.start), fmt)
                p = inout(tt / WIPE)
                x = int(frame.size[0] * p)
                comp = frame.copy()
                comp.paste(nframe.crop((0, 0, x, frame.size[1])), (0, 0))
                d = ImageDraw.Draw(comp)
                d.rectangle([x - 2, 0, x + 1, frame.size[1]], fill=ACC)
                frame = comp
        if preview:
            frame = frame.resize((int(frame.size[0] * scale), int(frame.size[1] * scale)), Image.LANCZOS)
        frame.save(os.path.join(out_dir, '%05d.jpg' % i), quality=93 if not preview else 80)
        if i % 60 == 0:
            print('frame', i, '/', n, flush=True)
    return n


import copy

PUR_NAMES = ['download.jpg', 'ChatGPT image.jpg', 'P4INZ_4k.png', 'p4inz-LinkedIn.png']

CUT_PLANS = {
    'tour45': [('hook', 2), ('wheel', 2), ('rotate', 2), ('notes', 2), ('map', 2), ('import', 4), ('focus', 1), ('contrast', 1), ('light', 1), ('yours', 1), ('home', 2), ('end', 4)],
    'promo30': [('hook', 2), ('wheel', 2), ('rotate', 2), ('notes', 2), ('import', 4), ('end', 4)],
    'loop15': [('hook', 2), ('rotate', 2), ('import', 2), ('end', 2)],
    'story1': [('hook', 2), ('wheel', 2), ('rotate', 2), ('notes', 2)],
    'story2': [('import', 3), ('focus', 1), ('contrast', 1), ('end', 3)],
}


def scaled(shot, new_dur):
    f = new_dur / shot.dur
    sh = copy.deepcopy(shot)
    sh.dur = new_dur
    if sh.warp:
        sh.warp = [(t * f, p) for t, p in sh.warp]
    sh.cam = Cam([(t * f, x, y, z) for (t, x, y, z) in sh.cam.keys])
    ops = []
    for op in sh.ops:
        op = list(op)
        op[1] *= f
        op[2] *= f
        ops.append(tuple(op))
    sh.ops = ops
    return sh


def assemble(lib, plan):
    out, t = [], 0.0
    for name, bars in plan:
        sh = lib[name]
        d = bars * BAR
        sh2 = scaled(sh, d) if abs(d - sh.dur) > 1e-6 else copy.deepcopy(sh)
        sh2.start = t
        out.append(sh2)
        t += d
    return out, t


def write_meta(shots, total, out_json, srt_path):
    meta = {'total': total, 'shots': [{'name': s.name, 'start': s.start, 'dur': s.dur} for s in shots], 'clicks': [], 'wipes': [], 'lands': []}
    for i, s in enumerate(shots):
        if i + 1 < len(shots):
            meta['wipes'].append(shots[i + 1].start)
        if s.kind != 'plate':
            continue
        n = max(2, int(s.dur * FPS))
        pts = [(s.plate_time(k / float(FPS)), k / float(FPS)) for k in range(n + 1)]
        for tt, e in P.ev:
            if e['type'] == 'mouseReleased' and e['button'] == 'left' or (e['type'] == 'mousePressed' and e['button'] == 'right'):
                if pts[0][0] <= tt <= pts[-1][0]:
                    best = min(pts, key=lambda q: abs(q[0] - tt))
                    if abs(best[0] - tt) < 0.06:
                        meta['clicks'].append(round(s.start + best[1], 3))
        if s.name == 'hook':
            meta['lands'] = [round(s.start + k * BEAT, 3) for k in range(8)]
    json.dump(meta, open(out_json, 'w'))
    # captions
    def ts(x):
        h = int(x // 3600); m = int(x % 3600 // 60); sec = x % 60
        return ('%02d:%02d:%06.3f' % (h, m, sec)).replace('.', ',')
    cues = []
    for s in shots:
        if s.kind == 'end':
            cues.append((s.start + BEAT * 2, s.start + s.dur, 'Free. Open source. Offline. github.com/p4inz-code/kanvaz'))
            continue
        for op in s.ops:
            if op[0] == 'head':
                cues.append((s.start + op[1], s.start + min(op[2], s.dur), ' '.join(op[4])))
            elif op[0] == 'word':
                cues.append((s.start + op[1], s.start + op[2], op[3]))
    with open(srt_path, 'w', encoding='utf-8') as fh:
        for i, (a, b, text) in enumerate(cues, 1):
            fh.write('%d' % i + chr(10) + '%s --> %s' % (ts(a), ts(b)) + chr(10) + text + chr(10) + chr(10))


def main():
    global P
    cut, fname = sys.argv[1], sys.argv[2]
    preview = '--preview' in sys.argv
    P = Plates()
    fmt = Fmt(fname)
    lib = shots_lib(fmt)
    shots, total = assemble(lib, CUT_PLANS[cut])
    tag = '%s-%s%s' % (cut, fname, '-prev' if preview else '')
    out = TMP + 'promo-render/%s/' % tag
    write_meta(shots, total, TMP + 'promo-render/%s-meta.json' % tag, TMP + 'promo-render/%s.srt' % tag)
    n = render_cut(shots, fmt, total, out, preview)
    video = out[:-1] + '-silent.mp4'
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', out + '%05d.jpg', '-c:v', 'libx264', '-crf', '16' if not preview else '24',
                           '-pix_fmt', 'yuv420p', video])
    print('wrote', video, n, 'frames')


if __name__ == '__main__':
    main()
