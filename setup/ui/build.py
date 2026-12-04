# Builds the setup window page: ONE self-contained index.html from _src.html. Icons and fonts live in
# assets/ here; the logo, screenshots and GIF come from the app's own assets/ folder, so they are never
# copied twice. Run from setup/ui:  python build.py   (needs Pillow)
import base64, glob, io, os, re
from PIL import Image

def b64(data): return base64.b64encode(data).decode('ascii')

# 1. icons as an inline SVG sprite (Lucide, ISC)
syms = []
for f in sorted(glob.glob('assets/icons/*.svg')):
    n = os.path.basename(f)[:-4]
    inner = re.search(r'<svg[^>]*>(.*)</svg>', open(f, encoding='utf-8').read(), re.S).group(1).strip()
    syms.append('<symbol id="i-%s" viewBox="0 0 24 24">%s</symbol>' % (n, inner))
sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + ''.join(syms) + '</svg>'

src = open('_src.html', encoding='utf-8').read().replace('<!--ICONS-->', sprite)

# 2. fonts into the CSS
for path in re.findall(r'url\((assets/fonts/[^)]+)\)', src):
    src = src.replace('url(%s)' % path, 'url(data:font/woff2;base64,%s)' % b64(open(path, 'rb').read()))

# 3. screenshots (downsized JPEG, still the real captures) and the logo
def jpeg(path, width=1400, q=82):
    im = Image.open(path).convert('RGB')
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=q, optimize=True)
    return 'data:image/jpeg;base64,' + b64(buf.getvalue())
APP = '../../assets/'
SHOTS = {'dark': 'screenshot-showcase-dark-v9.6.0.png', 'light': 'screenshot-showcase-light-v9.6.0.png', 'map': 'screenshot-mapview-v9.6.0.png', 'scratch': 'screenshot-scratchboard-v9.6.0.png'}
img = {n: jpeg(APP + f) for n, f in SHOTS.items()}
img['gif'] = 'data:image/gif;base64,' + b64(open(APP + 'gif-card-creation-v9.6.0.gif', 'rb').read())
img['logo'] = 'data:image/png;base64,' + b64(open(APP + 'icons/icon-128.png', 'rb').read())
inject = '<script>window.KZ_IMG=' + repr(img).replace("'", '"') + ';</script>\n'
src = src.replace('<script>\n(function(){', inject + '<script>\n(function(){', 1)

out = 'index.html'
open(out, 'w', encoding='utf-8').write(src)
print(out, round(len(src.encode('utf-8')) / 1024), 'KB,', len(syms), 'icons,', len(img), 'images')
