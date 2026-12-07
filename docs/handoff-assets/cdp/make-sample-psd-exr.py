"""Writes a tiny valid PSD (flat composite) and an uncompressed OpenEXR into a folder, for the import live test.
Run: python make-sample-psd-exr.py <folder>"""
import struct, sys, os

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
W, H = 96, 64

# ---- PSD: header, empty colour mode / resources / layer sections, raw composite
r = bytes((x * 255 // (W - 1)) for y in range(H) for x in range(W))
g = bytes((y * 255 // (H - 1)) for y in range(H) for x in range(W))
b = bytes(((x + y) * 255 // (W + H - 2)) for y in range(H) for x in range(W))
psd = b'8BPS' + struct.pack('>H', 1) + bytes(6) + struct.pack('>HIIHH', 3, H, W, 8, 3)
psd += struct.pack('>I', 0) + struct.pack('>I', 0) + struct.pack('>I', 0)
psd += struct.pack('>H', 0) + r + g + b
open(os.path.join(out, 'sample.psd'), 'wb').write(psd)


# ---- EXR: one part, scanline, no compression, three FLOAT channels
def attr(name, typ, data):
    return name.encode() + b'\0' + typ.encode() + b'\0' + struct.pack('<I', len(data)) + data

chans = b''
for c in (b'B', b'G', b'R'):
    chans += c + b'\0' + struct.pack('<iBBBBii', 2, 0, 0, 0, 0, 1, 1)
chans += b'\0'
hdr = b'v/1\x01' + struct.pack('<I', 2)
hdr += attr('channels', 'chlist', chans)
hdr += attr('compression', 'compression', b'\0')
hdr += attr('dataWindow', 'box2i', struct.pack('<iiii', 0, 0, W - 1, H - 1))
hdr += attr('displayWindow', 'box2i', struct.pack('<iiii', 0, 0, W - 1, H - 1))
hdr += attr('lineOrder', 'lineOrder', b'\0')
hdr += attr('pixelAspectRatio', 'float', struct.pack('<f', 1.0))
hdr += attr('screenWindowCenter', 'v2f', struct.pack('<ff', 0, 0))
hdr += attr('screenWindowWidth', 'float', struct.pack('<f', 1.0))
hdr += b'\0'
table_at = len(hdr)
line_size = 8 + W * 4 * 3
first = table_at + 8 * H
body = b''
table = b''
for y in range(H):
    table += struct.pack('<Q', first + len(body))
    row = struct.pack('<iI', y, W * 4 * 3)
    for ch in ('B', 'G', 'R'):
        vals = []
        for x in range(W):
            v = {'R': x / (W - 1), 'G': y / (H - 1), 'B': 0.5}[ch]
            vals.append(struct.pack('<f', v))
        row += b''.join(vals)
    body += row
open(os.path.join(out, 'sample.exr'), 'wb').write(hdr + table + body)
print('written')
