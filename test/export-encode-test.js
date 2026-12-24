/* The ICO, BMP and 24/8 bit PNG writers, checked by reading their bytes back. */
var assert = require('assert'), zlib = require('zlib');
var E = require('../src/export-encode.js');

function u32(b, at) { return (b[at] * 16777216) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3]; }
function le(b, at, n) { var v = 0; for (var i = n - 1; i >= 0; i--) v = v * 256 + b[at + i]; return v; }
function chunks(png) {
  var out = {}, at = 8;
  while (at < png.length) {
    var len = u32(png, at), type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]);
    out[type] = png.subarray(at + 8, at + 8 + len);
    assert.strictEqual(u32(png, at + 8 + len), E.crc32(png.subarray(at + 4, at + 8 + len)), 'crc of ' + type);
    at += 12 + len;
  }
  return out;
}

/* 3 x 2: red, green, blue / white, black, see-through */
var px = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255, 9, 9, 9, 0]);

(async function() {
  var q = E.quantise(px);
  assert.strictEqual(q.palette.length, 6, 'few colours are kept exactly');
  assert.deepStrictEqual(q.palette[q.index[2]], [0, 0, 255, 255]);
  assert.deepStrictEqual(q.palette[q.index[5]], [0, 0, 0, 0]);

  var many = new Uint8Array(4 * 1000);
  for (var i = 0; i < 1000; i++) { many[i * 4] = i % 256; many[i * 4 + 1] = (i * 7) % 256; many[i * 4 + 2] = (i >> 2) % 256; many[i * 4 + 3] = 255; }
  var m = E.quantise(many);
  assert.strictEqual(m.palette.length, 256, 'rich pictures are cut to 256');
  assert.strictEqual(m.index.length, 1000);

  var p24 = chunks(await E.png(px, 3, 2, 24));
  assert.strictEqual(p24.IHDR[9], 2);
  var raw = zlib.inflateSync(Buffer.from(p24.IDAT));
  assert.strictEqual(raw.length, 2 * (1 + 9));
  assert.deepStrictEqual(Array.from(raw.subarray(1, 4)), [255, 0, 0]);

  var p8 = chunks(await E.png(px, 3, 2, 8));
  assert.strictEqual(p8.IHDR[9], 3);
  assert.strictEqual(p8.PLTE.length, 18);
  assert.strictEqual(p8.tRNS.length, 6);
  assert.strictEqual(zlib.inflateSync(Buffer.from(p8.IDAT)).length, 2 * (1 + 3));

  var b24 = E.bmp(px, 3, 2, 24);
  assert.strictEqual(b24[0], 0x42);
  assert.strictEqual(le(b24, 2, 4), b24.length);
  assert.strictEqual(le(b24, 28, 2), 24);
  assert.strictEqual(b24.length, 54 + 12 * 2);
  assert.deepStrictEqual(Array.from(b24.subarray(54 + 12, 54 + 15)), [0, 0, 255], 'top row is stored last, as BGR');

  var b8 = E.bmp(px, 3, 2, 8);
  assert.strictEqual(le(b8, 28, 2), 8);
  assert.strictEqual(b8.length, 54 + 1024 + 4 * 2);

  var ico = E.ico([{ size: 16, png: new Uint8Array([1, 2, 3]) }, { size: 256, png: new Uint8Array([4, 5]) }]);
  assert.strictEqual(le(ico, 2, 2), 1);
  assert.strictEqual(le(ico, 4, 2), 2);
  assert.strictEqual(ico[6], 16);
  assert.strictEqual(ico[22], 0, '256 is written as 0');
  assert.strictEqual(le(ico, 18, 4), 38, 'first picture starts after the table');
  assert.strictEqual(le(ico, 34, 4), 41);
  assert.strictEqual(ico.length, 43);

  var grey = E.greyscale(new Uint8Array([255, 0, 0, 200]));
  assert.deepStrictEqual(Array.from(grey), [54, 54, 54, 200]);

  assert.strictEqual(E.inkFor('#FFFFFF'), '#000000');
  assert.strictEqual(E.inkFor('#1A1A22'), '#FFFFFF');
  assert.strictEqual(E.inkFor('#f4efe6'), '#000000');
  console.log('export-encode-test: all passed');
})().catch(function(e) { console.error(e); process.exit(1); });
