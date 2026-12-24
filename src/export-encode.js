/* export-encode.js (issue 78): the file writers the browser does not give us. canvas.toDataURL() makes only full-colour PNG,
   JPEG and WebP, so ICO, BMP and the 24 and 8 bit PNGs are written here, byte by byte. Pure functions on RGBA pixels, so
   test/export-encode-test.js runs them in plain Node. ES5. */

var KanvazEncode = (function() {

  /* ── colour reduction ── */

  /* Up to 256 colours (alpha included). A picture that already has 256 or fewer keeps them exactly; a richer one is
     reduced by median cut: split the box with the widest channel until there are 256, then take each box's average. */
  function quantise(rgba) {
    var n = rgba.length / 4, count = {}, list = [], i, key;
    for (i = 0; i < n; i++) {
      var o = i * 4, a = rgba[o + 3];
      key = a === 0 ? '0,0,0,0' : rgba[o] + ',' + rgba[o + 1] + ',' + rgba[o + 2] + ',' + a;
      if (count[key] === undefined) { count[key] = list.length; list.push({ c: a === 0 ? [0, 0, 0, 0] : [rgba[o], rgba[o + 1], rgba[o + 2], a], n: 0, key: key }); }
      list[count[key]].n++;
    }
    var boxes = [list];
    function widest(box) {
      var best = { ch: 0, range: 0 };
      for (var ch = 0; ch < 4; ch++) {
        var lo = 255, hi = 0;
        for (var k = 0; k < box.length; k++) { var v = box[k].c[ch]; if (v < lo) lo = v; if (v > hi) hi = v; }
        if (hi - lo > best.range) best = { ch: ch, range: hi - lo };
      }
      return best;
    }
    if (list.length > 256) {
      var info = [widest(list)];
      while (boxes.length < 256) {
        var pick = -1;
        for (i = 0; i < boxes.length; i++) if (boxes[i].length > 1 && (pick < 0 || info[i].range > info[pick].range)) pick = i;
        if (pick < 0) break;
        var box = boxes[pick], ch2 = info[pick].ch;
        box.sort(function(p, q) { return p.c[ch2] - q.c[ch2]; });
        var total = 0, half = 0, cut = 1;
        for (i = 0; i < box.length; i++) total += box[i].n;
        for (i = 0; i < box.length - 1; i++) { half += box[i].n; cut = i + 1; if (half * 2 >= total) break; }
        var a1 = box.slice(0, cut), a2 = box.slice(cut);
        boxes[pick] = a1; info[pick] = widest(a1);
        boxes.push(a2); info.push(widest(a2));
      }
    } else {
      boxes = [];
      for (i = 0; i < list.length; i++) boxes.push([list[i]]);
    }
    var palette = [], of = {};
    for (i = 0; i < boxes.length; i++) {
      var sum = [0, 0, 0, 0], w = 0, b = boxes[i], k2, c;
      for (k2 = 0; k2 < b.length; k2++) { w += b[k2].n; for (c = 0; c < 4; c++) sum[c] += b[k2].c[c] * b[k2].n; }
      for (c = 0; c < 4; c++) sum[c] = Math.round(sum[c] / w);
      palette.push(sum);
      for (k2 = 0; k2 < b.length; k2++) of[b[k2].key] = i;
    }
    var index = new Uint8Array(n);
    for (i = 0; i < n; i++) {
      var p = i * 4;
      index[i] = of[rgba[p + 3] === 0 ? '0,0,0,0' : rgba[p] + ',' + rgba[p + 1] + ',' + rgba[p + 2] + ',' + rgba[p + 3]];
    }
    return { palette: palette, index: index };
  }

  function greyscale(rgba) {
    for (var i = 0; i < rgba.length; i += 4) {
      var y = Math.round(0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]);
      rgba[i] = rgba[i + 1] = rgba[i + 2] = y;
    }
    return rgba;
  }

  /* ── PNG (24 bit and 8 bit) ── */

  var crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = [];
      for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; }
    }
    var r = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) r = crcTable[(r ^ bytes[i]) & 255] ^ (r >>> 8);
    return (r ^ 0xFFFFFFFF) >>> 0;
  }
  function chunk(type, data) {
    var out = new Uint8Array(12 + data.length), v = new DataView(out.buffer), i;
    v.setUint32(0, data.length);
    for (i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  }
  function join(parts) {
    var len = 0, i; for (i = 0; i < parts.length; i++) len += parts[i].length;
    var out = new Uint8Array(len), at = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], at); at += parts[i].length; }
    return out;
  }
  function deflate(bytes) {
    var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Response(stream).arrayBuffer().then(function(b) { return new Uint8Array(b); });
  }

  function png(rgba, w, h, depth) {
    var indexed = depth === 8, q = indexed ? quantise(rgba) : null;
    var bpp = indexed ? 1 : 3, row = 1 + w * bpp, raw = new Uint8Array(row * h), x, y, i;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var s = y * w + x, d = y * row + 1 + x * bpp;
        if (indexed) raw[d] = q.index[s];
        else { raw[d] = rgba[s * 4]; raw[d + 1] = rgba[s * 4 + 1]; raw[d + 2] = rgba[s * 4 + 2]; }
      }
    }
    var head = new Uint8Array(13), v = new DataView(head.buffer);
    v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; head[9] = indexed ? 3 : 2;
    var parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head)];
    if (indexed) {
      var plte = new Uint8Array(q.palette.length * 3), trns = new Uint8Array(q.palette.length), anyAlpha = false;
      for (i = 0; i < q.palette.length; i++) {
        plte[i * 3] = q.palette[i][0]; plte[i * 3 + 1] = q.palette[i][1]; plte[i * 3 + 2] = q.palette[i][2];
        trns[i] = q.palette[i][3]; if (trns[i] < 255) anyAlpha = true;
      }
      parts.push(chunk('PLTE', plte));
      if (anyAlpha) parts.push(chunk('tRNS', trns));
    }
    return deflate(raw).then(function(z) {
      parts.push(chunk('IDAT', z), chunk('IEND', new Uint8Array(0)));
      return join(parts);
    });
  }

  /* ── BMP (24 bit and 8 bit, bottom up, no transparency) ── */

  function bmp(rgba, w, h, depth) {
    var indexed = depth === 8, q = indexed ? quantise(rgba) : null;
    var bits = indexed ? 8 : 24, row = Math.floor((bits * w + 31) / 32) * 4;
    var off = 54 + (indexed ? 1024 : 0), size = off + row * h;
    var out = new Uint8Array(size), v = new DataView(out.buffer), x, y, i;
    out[0] = 0x42; out[1] = 0x4D; v.setUint32(2, size, true); v.setUint32(10, off, true);
    v.setUint32(14, 40, true); v.setInt32(18, w, true); v.setInt32(22, h, true); v.setUint16(26, 1, true); v.setUint16(28, bits, true);
    v.setUint32(34, row * h, true); v.setInt32(38, 2835, true); v.setInt32(42, 2835, true);
    if (indexed) {
      v.setUint32(46, 256, true);
      for (i = 0; i < q.palette.length; i++) { out[54 + i * 4] = q.palette[i][2]; out[55 + i * 4] = q.palette[i][1]; out[56 + i * 4] = q.palette[i][0]; }
    }
    for (y = 0; y < h; y++) {
      var at = off + (h - 1 - y) * row;
      for (x = 0; x < w; x++) {
        var s = y * w + x;
        if (indexed) out[at + x] = q.index[s];
        else { out[at + x * 3] = rgba[s * 4 + 2]; out[at + x * 3 + 1] = rgba[s * 4 + 1]; out[at + x * 3 + 2] = rgba[s * 4]; }
      }
    }
    return out;
  }

  /* ── ICO: several square PNGs in one file (Windows reads PNG entries since Vista) ── */

  function ico(images) {
    var head = new Uint8Array(6 + 16 * images.length), v = new DataView(head.buffer), at = head.length, i;
    v.setUint16(2, 1, true); v.setUint16(4, images.length, true);
    for (i = 0; i < images.length; i++) {
      var e = 6 + i * 16, sz = images[i].size;
      head[e] = sz >= 256 ? 0 : sz; head[e + 1] = head[e];
      v.setUint16(e + 4, 1, true); v.setUint16(e + 6, 32, true);
      v.setUint32(e + 8, images[i].png.length, true); v.setUint32(e + 12, at, true);
      at += images[i].png.length;
    }
    var parts = [head];
    for (i = 0; i < images.length; i++) parts.push(images[i].png);
    return join(parts);
  }

  function dataUrl(bytes, mime) {
    var s = '', step = 0x8000;
    for (var i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return 'data:' + mime + ';base64,' + btoa(s);
  }

  /* Black or white, whichever reads better on this colour. One of the two always passes WCAG AA. */
  function inkFor(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    if (!m) return '#FFFFFF';
    var n = parseInt(m[1], 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255], w = [0.2126, 0.7152, 0.0722], L = 0;
    for (var i = 0; i < 3; i++) { var x = c[i] / 255; L += w[i] * (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); }
    return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#000000' : '#FFFFFF';
  }

  return { quantise: quantise, greyscale: greyscale, png: png, bmp: bmp, ico: ico, dataUrl: dataUrl, inkFor: inkFor, crc32: crc32 };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = KanvazEncode;
