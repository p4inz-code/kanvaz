/* pur-import.js — PureRef .pur file parser (main process)
   Reverse-engineered binary format based on FyorDev/PureRef-format.
   Extracts embedded PNG images + positions/scales. */

/* Audit fix (live-tested against a real PureRef 2.1.x file): the
   original reverse-engineered format only ever scanned for PNG —
   real-world boards routinely embed JPEG (confirmed: a real test file
   returned 0 images because its one embedded photo was JPEG, not PNG,
   and the scanner never even looked for a JPEG signature). Generalized
   to a list of known formats; the scan loop below finds whichever
   signature occurs EARLIEST in the remaining buffer, not just PNG's.
   Each format supplies its own head signature and a way to find where
   that specific image ends, either by scanning for a trailer (PNG's
   IEND chunk, JPEG's EOI marker, GIF's trailer byte) or, more reliably
   where the format allows it, by reading an explicit length straight
   out of the format's own header (BMP stores its total file size at a
   fixed offset — no scanning, no ambiguity). */
var IMAGE_FORMATS = [
  {
    mime: 'image/png',
    head: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    findEnd: pngEnd
  },
  {
    mime: 'image/jpeg',
    head: Buffer.from([0xFF, 0xD8, 0xFF]),
    findEnd: jpegEnd
  },
  {
    mime: 'image/gif',
    head: Buffer.from('GIF89a', 'ascii'),
    findEnd: gifEnd
  },
  {
    mime: 'image/gif',
    head: Buffer.from('GIF87a', 'ascii'),
    findEnd: gifEnd
  },
  {
    mime: 'image/bmp',
    head: Buffer.from('BM', 'ascii'),
    findEnd: function(buf, headIdx) {
      /* BMP's own header stores the exact total file size (LE uint32)
         at byte offset 2 — no scanning needed, and no ambiguity the
         way a trailer-byte search could have. */
      if (headIdx + 6 > buf.length) return -1;
      var size = buf.readUInt32LE(headIdx + 2);
      var end = headIdx + size;
      return (size > 0 && end <= buf.length) ? end : -1;
    }
  },
  {
    /* WebP (4.8.0) — a RIFF container: "RIFF" + 4-byte LE chunk size +
       "WEBP" fourCC. "RIFF" alone is too generic to use as the head
       signature (WAV/AVI/others share it) — findEnd verifies the WEBP
       fourCC explicitly and returns -1 (not a match) if it's some other
       RIFF-based format, same "no match here, stop scanning for more
       images" fallback every other format's findEnd already has for an
       unparseable case. Like BMP, the exact size is read straight out
       of the header — no trailer-scanning ambiguity. */
    mime: 'image/webp',
    head: Buffer.from('RIFF', 'ascii'),
    findEnd: function(buf, headIdx) {
      if (headIdx + 12 > buf.length) return -1;
      if (buf.toString('ascii', headIdx + 8, headIdx + 12) !== 'WEBP') return -1;
      var size = buf.readUInt32LE(headIdx + 4);
      var end = headIdx + 8 + size;
      return (size > 0 && end <= buf.length) ? end : -1;
    }
  }
];

/* GIF: the end is found by walking the file's own blocks (header, colour tables, extensions, image data), never by looking for a
   0x3B byte. 0x3B is also an ordinary value inside compressed picture data, so the old search cut animated GIFs short, which is
   why a GIF could come in as a still or a broken picture. If the walk finds something wrong it falls back to the old search. */
function gifEnd(buf, headIdx) {
  var p = headIdx + 6, n = buf.length;
  function subBlocks(q) {
    while (q < n) {
      var len = buf[q++];
      if (len === 0) return q;
      q += len;
    }
    return -1;
  }
  if (p + 7 > n) return -1;
  var flags = buf[p + 4];
  p += 7;
  if (flags & 0x80) p += 3 * (1 << ((flags & 7) + 1));
  var guard = 0;
  while (p < n && guard++ < 200000) {
    var b = buf[p++];
    if (b === 0x3B) return p;
    if (b === 0x21) {                       /* extension: label, then sub-blocks */
      p++;
      p = subBlocks(p);
      if (p === -1) break;
    } else if (b === 0x2C) {                /* image: 9 byte descriptor, optional colour table, code size, sub-blocks */
      if (p + 9 > n) break;
      var f2 = buf[p + 8];
      p += 9;
      if (f2 & 0x80) p += 3 * (1 << ((f2 & 7) + 1));
      p++;
      p = subBlocks(p);
      if (p === -1) break;
    } else {
      break;
    }
  }
  var trailerIdx = buf.indexOf(0x3B, headIdx + 6);
  return trailerIdx === -1 ? -1 : trailerIdx + 1;
}

/* JPEG: walk the segments. The first FF D9 is not always the end, because a JPEG can carry a small JPEG thumbnail inside its
   EXIF data and that thumbnail ends with its own FF D9. After the scan header (FF DA) the picture data runs until a marker that
   is not a restart marker or a stuffed FF 00. */
function jpegEnd(buf, headIdx) {
  var p = headIdx + 2, n = buf.length, guard = 0;
  while (p + 1 < n && guard++ < 100000) {
    if (buf[p] !== 0xFF) { p++; continue; }
    var m = buf[p + 1];
    if (m === 0xFF) { p++; continue; }
    if (m === 0xD9) return p + 2;
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { p += 2; continue; }
    if (p + 3 >= n) break;
    var len = buf.readUInt16BE(p + 2);
    if (len < 2) break;
    p += 2 + len;
    if (m === 0xDA) {                       /* entropy coded data follows */
      while (p + 1 < n) {
        if (buf[p] === 0xFF && buf[p + 1] !== 0x00 && !(buf[p + 1] >= 0xD0 && buf[p + 1] <= 0xD7) && buf[p + 1] !== 0xFF) break;
        p++;
      }
    }
  }
  var eoi = Buffer.from([0xFF, 0xD9]);
  var endIdx = indexOf(buf, eoi, headIdx + 3);
  return endIdx === -1 ? -1 : endIdx + 2;
}

/* PNG: walk the chunks until IEND (length, type, data, CRC). */
function pngEnd(buf, headIdx) {
  var p = headIdx + 8, n = buf.length, guard = 0;
  while (p + 12 <= n && guard++ < 100000) {
    var len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8);
    var next = p + 12 + len;
    if (next > n) break;
    if (type === 'IEND') return next;
    if (!/^[A-Za-z]{4}$/.test(type)) break;
    p = next;
  }
  var foot = Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
  var footIdx = indexOf(buf, foot, headIdx + 8);
  return footIdx === -1 ? -1 : footIdx + 12;
}

/* Kept for readable references elsewhere in this file (item/footer
   parsing never touched image bytes directly, only IMAGE_FORMATS does). */
var GRAPHICS_IMAGE_ITEM = 34;
var GRAPHICS_TEXT_ITEM  = 32;

/* Sane upper bound on tracked entries (real images + raw 4-byte transform-
   id gaps between them). A well-formed PureRef board — even a large mood
   board, doesn't come close to this; a file that does is almost
   certainly misaligned/corrupted parsing, not real data, and would
   otherwise grind for a very long time before failing anyway. Fail fast
   instead. */
var MAX_TRACKED_ENTRIES = 50000;

/* ── Buffer reader with a moving cursor ── */

function PurReader(buf) {
  this.buf = buf;
  this.pos = 0;
}

PurReader.prototype.skip = function(n) { this.pos += n; };

PurReader.prototype.readUInt32BE = function() {
  var v = this.buf.readUInt32BE(this.pos);
  this.pos += 4;
  return v;
};

PurReader.prototype.readInt32BE = function() {
  var v = this.buf.readInt32BE(this.pos);
  this.pos += 4;
  return v;
};

PurReader.prototype.readDoubleBE = function() {
  var v = this.buf.readDoubleBE(this.pos);
  this.pos += 8;
  return v;
};

PurReader.prototype.readBigUInt64BE = function() {
  /* Node 10 may not have readBigUInt64BE — read as two uint32 */
  var hi = this.buf.readUInt32BE(this.pos);
  var lo = this.buf.readUInt32BE(this.pos + 4);
  this.pos += 8;
  return hi * 0x100000000 + lo;
};

PurReader.prototype.readUInt8 = function() {
  var v = this.buf.readUInt8(this.pos);
  this.pos += 1;
  return v;
};

PurReader.prototype.readUInt16BE = function() {
  var v = this.buf.readUInt16BE(this.pos);
  this.pos += 2;
  return v;
};

PurReader.prototype.peekUInt32BE = function(offset) {
  return this.buf.readUInt32BE(this.pos + (offset || 0));
};

PurReader.prototype.peekBigUInt64BE = function(offset) {
  var p = this.pos + (offset || 0);
  var hi = this.buf.readUInt32BE(p);
  var lo = this.buf.readUInt32BE(p + 4);
  return hi * 0x100000000 + lo;
};

PurReader.prototype.readSlice = function(n) {
  var s = this.buf.slice(this.pos, this.pos + n);
  this.pos += n;
  return s;
};

PurReader.prototype.readMatrix = function() {
  /* 48 bytes: 4 doubles used (bytes 16-24 skipped) */
  var m0 = this.readDoubleBE();
  var m1 = this.readDoubleBE();
  this.skip(8); /* unused 8 bytes */
  var m2 = this.readDoubleBE();
  var m3 = this.readDoubleBE();
  return [m0, m1, m2, m3];
};

PurReader.prototype.readString = function() {
  var len = this.readUInt32BE();
  if (len === 0) return '';
  var raw = this.buf.slice(this.pos, this.pos + len);
  this.pos += len;
  /* UTF-16 BE */
  var str = '';
  for (var i = 0; i < raw.length - 1; i += 2) {
    str += String.fromCharCode((raw[i] << 8) | raw[i + 1]);
  }
  return str;
};

PurReader.prototype.remaining = function() {
  return this.buf.length - this.pos;
};


/* ── Main parse function ── */

function parsePurFile(buffer) {
  if (!buffer || buffer.length < 224) {
    throw new Error('File too small to be a valid PureRef file');
  }

  /* PureRef 2.x keeps its pictures in a database. Read that first: it finds every picture with its name. */
  var dbRead = null;
  try { dbRead = readPurDatabase(buffer); } catch (e1) { dbRead = null; }
  if (dbRead && dbRead.images.length) {
    var DB_COLS = 4, DB_CELL = 480, DB_GAP = 32, dbResults = [], dbi, placed = false;
    var byId = {}, itemById = {}, ii, it;
    for (dbi = 0; dbi < dbRead.images.length; dbi++) byId[dbRead.images[dbi].id] = dbRead.images[dbi];
    for (ii = 0; ii < dbRead.items.length; ii++) itemById[dbRead.items[ii].id] = dbRead.items[ii];
    for (ii = 0; ii < dbRead.imageItems.length; ii++) {
      it = dbRead.imageItems[ii];
      var pic = byId[it.image], itm = itemById[it.id];
      if (!pic || !itm) continue;
      var a = itm.m, c2 = it.m;
      dbResults.push({
        dataUrl: pic.dataUrl || (pic.dataUrl = 'data:' + pic.mime + ';base64,' + pic.buf.toString('base64')),
        x: Math.round(a[0] * c2[6] + a[3] * c2[7] + a[6]), y: Math.round(a[1] * c2[6] + a[4] * c2[7] + a[7]),
        scaleX: Math.sqrt(a[0] * a[0] + a[1] * a[1]) * Math.sqrt(c2[0] * c2[0] + c2[1] * c2[1]) || 1,
        scaleY: Math.sqrt(a[3] * a[3] + a[4] * a[4]) * Math.sqrt(c2[3] * c2[3] + c2[4] * c2[4]) || 1,
        name: itm.name || pic.name, zLayer: itm.z === null ? ii : itm.z
      });
    }
    placed = dbResults.length > 0;
    /* Pictures with no readable place (a damaged item list) still come in, in a grid under the placed ones. */
    var used = {}, gx = 0, gy = 0, extra = 0;
    for (ii = 0; ii < dbRead.imageItems.length; ii++) used[dbRead.imageItems[ii].image] = true;
    if (placed) { for (ii = 0; ii < dbResults.length; ii++) gy = Math.max(gy, dbResults[ii].y); gy += DB_CELL + DB_GAP; }
    for (dbi = 0; dbi < dbRead.images.length; dbi++) {
      var di = dbRead.images[dbi];
      if (placed && used[di.id]) continue;
      dbResults.push({
        dataUrl: di.dataUrl || (di.dataUrl = 'data:' + di.mime + ';base64,' + di.buf.toString('base64')),
        x: (extra % DB_COLS) * (DB_CELL + DB_GAP), y: gy + Math.floor(extra / DB_COLS) * (DB_CELL + DB_GAP),
        scaleX: 1, scaleY: 1, name: di.name, zLayer: 100000 + dbi
      });
      extra++;
    }
    dbResults.sort(function(p, q) { return p.zLayer - q.zLayer; });
    return { images: dbResults, count: dbResults.length, skippedGaps: dbRead.skipped, laidOutAsGrid: !placed || extra > 0, singleFallback: false, fromDatabase: true, placed: placed,
      diagnostics: describePur(buffer, [], []) + '\ndatabase pictures: ' + dbRead.images.length + ', placed: ' + (dbResults.length - extra) + ', skipped cells: ' + dbRead.skipped };
  }

  var r = new PurReader(buffer);

  /* Track absolute positions for image↔transform linking */
  var images = [];       /* { absStart, absEnd, pngBuf, mime } */
  var imageItems = [];   /* parsed GraphicsImageItems */
  var textItems = [];    /* parsed GraphicsTextItems (ignored for import) */

  /* ── Header ──
     Audit fix (live-tested): the original 224-byte fixed header only
     held for whichever PureRef format-version the reverse-engineering
     was based on. A real PureRef 2.1.x file has a variable-length
     version-string preamble instead, and its one embedded JPEG started
     at byte ~106, well BEFORE the old code's r.pos=224 starting point,
     so the image scan below would search forward from 224 and skip
     straight past it. canvas/zoom were never even used in this
     function's return value, so there's nothing depending on the
     header actually being exactly 224 bytes; the image scan starts
     from 0 instead, which finds the same images either way on an
     older-format file (a signature is a signature, regardless of scan
     start point) and no longer misses images on files with a shorter
     or differently-shaped header. */
  var canvas = (buffer.length >= 144)
    ? [r.buf.readDoubleBE(112), r.buf.readDoubleBE(120), r.buf.readDoubleBE(128), r.buf.readDoubleBE(136)]
    : null;
  var zoom = (buffer.length >= 152) ? r.buf.readDoubleBE(144) : null;
  r.pos = 0;

  /* ── Read embedded images (any known format — see IMAGE_FORMATS) ──
     Finds whichever format's signature occurs EARLIEST from the current
     position, not just PNG's, a board can freely mix PNG/JPEG/GIF/BMP
     across different embedded items.

     Perf fix (caught by this file's own regression test, not just
     inspection): a naive version of this re-ran indexOf() for EVERY
     format on EVERY call, unconditionally. Each indexOf that finds
     nothing has to scan all the way to the end of the remaining buffer
     to conclude that, so on a board that's all-PNG (indexOf-favorite
     case for the other 4 formats to constantly come up empty), this
     amplified the exact O(images × buffer-length) blowup the earlier
     absStart-map fix was written specifically to eliminate (measured:
     40,000 images went from ~50ms back up to ~51s). Fixed by caching
     each format's next known position and only re-searching a format
     once we've advanced past its cached hit, every byte in the buffer
     still only gets scanned a bounded number of times overall, same
     complexity class as the single-format version had. */
  var formatNextIdx = [];
  for (var fi0 = 0; fi0 < IMAGE_FORMATS.length; fi0++) formatNextIdx.push(-2); /* -2 = not searched yet */

  function findNextImage(fromPos) {
    var best = null;
    for (var f = 0; f < IMAGE_FORMATS.length; f++) {
      if (formatNextIdx[f] === -2 || (formatNextIdx[f] !== -1 && formatNextIdx[f] < fromPos)) {
        formatNextIdx[f] = indexOf(r.buf, IMAGE_FORMATS[f].head, fromPos);
      }
      var idx = formatNextIdx[f];
      if (idx !== -1 && (!best || idx < best.headIdx)) {
        best = { headIdx: idx, format: IMAGE_FORMATS[f] };
      }
    }
    return best;
  }

  var hitItemMarker = false;
  var gapRefs = 0, skippedGaps = 0;   /* 4-byte entries read between images, and how many oversized gaps were skipped */
  imageScan:
  while (r.remaining() > 12) {
    var next = findNextImage(r.pos);
    if (!next) break;
    var headIdx = next.headIdx;

    /* Duplicates (4-byte transform ID refs) before the next image.
       Audit fix (live-tested against a real file): this used to
       unconditionally treat every byte up to the next image signature
       as a raw dup entry — but a real PureRef 2.1.x file interleaves
       GraphicsImageItem/GraphicsTextItem records BETWEEN images, not
       strictly after all of them. Without this check, a real item
       record sitting in that gap got shredded into meaningless 4-byte
       "dup" chunks, and the scan sailed on toward the next image
       signature (in this file, an internal thumbnail) — completely
       skipping the transform data the image needed to ever be linked
       to a position on the board, so it silently came back as zero
       results despite the image bytes themselves being found. Now:
       the instant the same type-marker check the item-loop itself uses
       matches, stop scanning for more images entirely so the item loop
       below picks up from exactly here. */
    while (r.pos < headIdx && (headIdx - r.pos) >= 4) {
      if (r.remaining() >= 12) {
        var maybeType = r.peekUInt32BE(8);
        if (maybeType === GRAPHICS_IMAGE_ITEM || maybeType === GRAPHICS_TEXT_ITEM) {
          hitItemMarker = true;
          break imageScan;
        }
      }
      if (++gapRefs > MAX_TRACKED_ENTRIES) {
        /* A gap this long is not a list of transform ids. It is data this parser does not understand
           (an image format it does not know, or a newer PureRef layout). Skip the gap and keep scanning
           for the next image rather than refusing the whole file. */
        skippedGaps++;
        r.pos = headIdx;
        break;
      }
      var dupBuf = r.readSlice(4);
      images.push({ absStart: r.pos - 4, absEnd: r.pos, pngBuf: dupBuf, isDup: true });
    }

    var imgEnd = next.format.findEnd(r.buf, headIdx);
    if (imgEnd === -1) break;

    var imgBuf = r.buf.slice(headIdx, imgEnd);
    images.push({ absStart: headIdx, absEnd: imgEnd, pngBuf: imgBuf, isDup: false, mime: next.format.mime });
    r.pos = imgEnd;
  }

  /* Remaining 4-byte refs after last PNG, before items start */
  while (r.remaining() >= 12) {
    var typeCheck = r.peekUInt32BE(8);
    if (typeCheck === GRAPHICS_IMAGE_ITEM || typeCheck === GRAPHICS_TEXT_ITEM) break;
    if (r.remaining() < 4) break;
    if (++gapRefs > MAX_TRACKED_ENTRIES) { skippedGaps++; break; }   /* unknown data after the last image: stop, keep what was found */
    var dupBuf2 = r.readSlice(4);
    images.push({ absStart: r.pos - 4, absEnd: r.pos, pngBuf: dupBuf2, isDup: true });
  }

  /* ── Read items (transforms) ── */
  while (r.remaining() >= 12) {
    var itemType;
    try {
      itemType = r.peekUInt32BE(8);
    } catch (e) {
      break;
    }

    if (itemType === GRAPHICS_IMAGE_ITEM) {
      try {
        imageItems.push(readGraphicsImageItem(r));
      } catch (e) {
        /* Corrupt item — skip to next parseable section */
        break;
      }
    } else if (itemType === GRAPHICS_TEXT_ITEM) {
      try {
        readGraphicsTextItem(r);
      } catch (e) {
        break;
      }
    } else {
      break;
    }
  }

  /* ── Footer: folder location + ID↔address mapping ── */
  var idToAddress = {};
  if (r.remaining() > 4) {
    try { r.readString(); } catch (e) { /* folder location — ignore */ }
  }

  for (var m = 0; m < imageItems.length && r.remaining() >= 20; m++) {
    var refId = r.readUInt32BE();
    var refStart = r.readBigUInt64BE();
    var refEnd = r.readBigUInt64BE();
    idToAddress[refId] = { start: refStart, end: refEnd };
  }

  /* ── Link transforms to images ──
     Audit fix: this used to be a nested `for` inside a `for` (every
     transform re-scanning the ENTIRE images array looking for a
     matching absStart). `images` routinely holds thousands of entries
     on real files — the raw 4-byte transform-id gaps between embedded
     PNGs each become one array entry (see the PNG-scan loop above) —
     so this was O(imageItems × images), which on a large board turned
     a sub-second parse into a multi-minute-or-worse hang. A one-time
     absStart→index map makes each lookup O(1) instead. */
  var byAbsStart = {};
  for (var bi = 0; bi < images.length; bi++) {
    if (!images[bi].isDup) byAbsStart[images[bi].absStart] = bi;
  }

  for (var t = 0; t < imageItems.length; t++) {
    var item = imageItems[t];
    var addr = idToAddress[item.id];
    if (!addr) continue;

    var imgIdx = byAbsStart[addr.start];
    if (imgIdx !== undefined) {
      if (!images[imgIdx].transforms) images[imgIdx].transforms = [];
      images[imgIdx].transforms.push(item);
    }
  }

  /* ── Handle duplicates ──
     Duplicate images are 4-byte buffers containing the transform.id of
     the original. Same fix as above: this used to re-scan every image
     (and every one of ITS transforms) per duplicate — O(images² ×
     avg transforms) in the worst case. A one-time transform-id→image-
     index map makes it O(images) total instead. */
  var transformIdToImgIndex = {};
  for (var oi = 0; oi < images.length; oi++) {
    if (images[oi].isDup || !images[oi].transforms) continue;
    for (var oti = 0; oti < images[oi].transforms.length; oti++) {
      transformIdToImgIndex[images[oi].transforms[oti].id] = oi;
    }
  }

  for (var d = 0; d < images.length; d++) {
    if (images[d].isDup && images[d].pngBuf.length === 4) {
      var dupId = images[d].pngBuf.readUInt32BE(0);
      if (dupId === 0xFFFFFFFF) continue; /* image link, not duplicate */
      var origIdx = transformIdToImgIndex[dupId];
      if (origIdx !== undefined && images[d].transforms) {
        for (var dt = 0; dt < images[d].transforms.length; dt++) {
          images[origIdx].transforms.push(images[d].transforms[dt]);
        }
      }
    }
  }

  /* ── Build result: only real images with transforms ── */
  var results = [];
  var hasLinked = false;
  for (var ri = 0; ri < images.length; ri++) {
    var im = images[ri];
    if (im.isDup || !im.transforms || im.transforms.length === 0) continue;

    var b64 = im.pngBuf.toString('base64');
    /* Audit fix (live-tested): this was hardcoded to image/png regardless
       of what was actually extracted — harmless for an actual PNG, but
       a JPEG/GIF/BMP served with the wrong MIME in its data: URL can
       fail to decode in some contexts even when the underlying bytes
       are perfectly valid. Uses the format that actually matched. */
    var dataUrl = 'data:' + (im.mime || 'image/png') + ';base64,' + b64;

    for (var ti = 0; ti < im.transforms.length; ti++) {
      var tr = im.transforms[ti];
      results.push({
        dataUrl: dataUrl,
        x: Math.round(tr.x),
        y: Math.round(tr.y),
        scaleX: tr.matrix[0],
        scaleY: tr.matrix[3],
        name: tr.name || tr.source || 'image',
        zLayer: tr.zLayer
      });
    }
  }

  /* ── Fallback: grid-arrange raw images if transform-linking found
     nothing ──
     Audit fix (live-tested against a real PureRef 2.1.x file): the
     transform/item byte layout above is reverse-engineered from an
     older format version, and a real file from a newer PureRef build
     can interleave items differently enough that linking finds zero
     matches even though the images themselves were extracted
     perfectly fine. Previously that meant the import came back
     completely empty, "No images found", despite the file
     genuinely containing real photos, which is a much worse failure
     mode than "found the images but couldn't recover their exact
     PureRef layout". If linking produced nothing, fall back to every
     distinct real (non-dup) image found in the byte scan, arranged in
     a simple grid instead of at their original PureRef positions.
     Small (<2KB) images are skipped here specifically because
     PureRef's own internal UI thumbnails are consistently tiny
     compared to actual embedded photos — a real user-placed image is
     essentially never that small. */
  hasLinked = results.length > 0;
  if (results.length === 0) {
    var GRID_COLS = 4, GRID_CELL = 320, GRID_GAP = 24, MIN_FALLBACK_BYTES = 2048;
    var col = 0, row = 0;
    for (var fi = 0; fi < images.length; fi++) {
      var fim = images[fi];
      if (fim.isDup || !fim.mime || fim.pngBuf.length < MIN_FALLBACK_BYTES) continue;
      results.push({
        dataUrl: 'data:' + fim.mime + ';base64,' + fim.pngBuf.toString('base64'),
        x: col * (GRID_CELL + GRID_GAP),
        y: row * (GRID_CELL + GRID_GAP),
        scaleX: 1,
        scaleY: 1,
        name: 'image-' + (results.length + 1),
        zLayer: results.length
      });
      col++;
      if (col >= GRID_COLS) { col = 0; row++; }
    }
  }

  /* Where the layout could not be read and only ONE picture came out, the caller says so plainly: a board with several pictures
     in a layout Kanvaz cannot read yet looks exactly like this, and the one picture can be the board's own preview image. */
  var singleFallback = !hasLinked && results.length === 1;

  /* Sort by z-layer so cards stack correctly */
  results.sort(function(a, b) { return a.zLayer - b.zLayer; });

  return {
    images: results, count: results.length, skippedGaps: skippedGaps, laidOutAsGrid: results.length > 0 && !hasLinked,
    singleFallback: singleFallback, diagnostics: describePur(buffer, images, imageItems)
  };
}

/* A short, private description of a file's structure for a bug report: sizes, signature counts and the first bytes. It never
   contains a picture, a name or any text from the board. */
function describePur(buf, images, items) {
  function count(sig) { var n = 0, i = indexOf(buf, sig, 0); while (i !== -1 && n < 100000) { n++; i = indexOf(buf, sig, i + 1); } return n; }
  var pre = '';
  for (var i = 0; i < Math.min(160, buf.length); i++) { var c = buf[i]; pre += (c >= 32 && c < 127) ? String.fromCharCode(c) : '.'; }
  var real = 0, big = [];
  for (var k = 0; k < images.length; k++) if (!images[k].isDup && images[k].mime) { real++; big.push(images[k].mime.replace('image/', '') + ':' + images[k].pngBuf.length); }
  return [
    'PureRef file report',
    'size: ' + buf.length + ' bytes',
    'first bytes: ' + buf.slice(0, 48).toString('hex'),
    'readable start: ' + pre,
    'png signatures: ' + count(Buffer.from([137, 80, 78, 71])) + ', jpeg: ' + count(Buffer.from([0xFF, 0xD8, 0xFF])) + ', gif: ' + count(Buffer.from('GIF8', 'ascii')) + ', webp: ' + count(Buffer.from('WEBP', 'ascii')) + ', zlib: ' + count(Buffer.from([0x78, 0x9c])),
    'pictures found: ' + real + (big.length ? ' (' + big.slice(0, 20).join(' ') + ')' : ''),
    'items read: ' + (items ? items.length : 0)
  ].join('\n');
}



/* ── Salvage ──
   The strict reader above needs the board's layout records. When they cannot be read (a newer PureRef, a damaged file) this
   reader ignores them completely and just lifts every whole picture out of the bytes, in file order, into a grid. It has no
   structure to get wrong, so it works on anything that holds pictures. */
function salvagePurFile(buffer) {
  var images = [];
  if (!buffer || !buffer.length) return { images: [], count: 0, laidOutAsGrid: true, skippedGaps: 0, singleFallback: false, salvaged: true, diagnostics: describePur(Buffer.alloc(0), [], []) };
  var next = [], f, pos = 0, guard = 0, MIN = 2048, seen = {};
  for (f = 0; f < IMAGE_FORMATS.length; f++) next.push(-2);
  while (pos < buffer.length - 8 && guard++ < 200000) {
    var best = null;
    for (f = 0; f < IMAGE_FORMATS.length; f++) {
      if (next[f] === -2 || (next[f] !== -1 && next[f] < pos)) next[f] = indexOf(buffer, IMAGE_FORMATS[f].head, pos);
      if (next[f] !== -1 && (!best || next[f] < best.at)) best = { at: next[f], fmt: IMAGE_FORMATS[f] };
    }
    if (!best) break;
    var end;
    try { end = best.fmt.findEnd(buffer, best.at); } catch (e) { end = -1; }
    if (end === -1 || end <= best.at) { pos = best.at + 1; continue; }
    var piece = buffer.slice(best.at, end);
    if (piece.length >= MIN) {
      var key = piece.length + ':' + piece.slice(0, 32).toString('hex') + piece.slice(piece.length - 16).toString('hex');
      if (!seen[key]) { seen[key] = true; images.push({ absStart: best.at, absEnd: end, pngBuf: piece, isDup: false, mime: best.fmt.mime }); }
    }
    pos = end;
  }
  var results = [], col = 0, row = 0;
  for (var i = 0; i < images.length && i < 5000; i++) {
    results.push({ dataUrl: 'data:' + images[i].mime + ';base64,' + images[i].pngBuf.toString('base64'), x: col * 344, y: row * 344, scaleX: 1, scaleY: 1, name: 'image-' + (i + 1), zLayer: i });
    col++; if (col >= 4) { col = 0; row++; }
  }
  return { images: results, count: results.length, laidOutAsGrid: true, skippedGaps: 0, singleFallback: results.length === 1, salvaged: true, diagnostics: describePur(buffer, images, []) };
}

/* ── Item readers ── */

function readGraphicsImageItem(r) {
  var transformEnd = r.readBigUInt64BE();
  var stdTextLen = r.peekUInt32BE(4);
  r.skip(12 + stdTextLen);

  var bruteForce = false;
  if (r.peekUInt32BE(0) === 0) {
    bruteForce = true;
    r.skip(4);
  }

  var source = '';
  if (r.peekInt32BE(0) === -1) {
    r.skip(4);
  } else {
    source = r.readString();
  }

  var name = '';
  if (!bruteForce) {
    if (r.peekInt32BE(0) === -1) {
      r.skip(4);
    } else {
      name = r.readString();
    }
  }

  r.skip(8); /* unknown float */

  var matrix = r.readMatrix();
  var x = r.readDoubleBE();
  var y = r.readDoubleBE();

  r.skip(8); /* second unknown float */

  var id = r.readUInt32BE();
  var zLayer = r.readDoubleBE();

  /* matrixBeforeCrop */
  r.readMatrix();
  /* xCrop, yCrop */
  r.readDoubleBE();
  r.readDoubleBE();
  /* scaleCrop */
  r.readDoubleBE();

  /* Crop points */
  var pointCount = r.readUInt32BE();
  for (var p = 0; p < pointCount; p++) {
    r.skip(4);  /* unknown 4 bytes per point */
    r.readDoubleBE(); /* x */
    r.readDoubleBE(); /* y */
  }

  /* Read number_of_children from near the end, skip remaining */
  var bytesLeft = transformEnd - r.pos;
  if (bytesLeft > 0) r.skip(bytesLeft);

  /* Text children — simplified: skip them for import purposes */
  /* We'd need to peek at the count before the skip, but for import
     we only care about images. The transformEnd skip handles it. */

  return {
    id: id,
    x: x,
    y: y,
    matrix: matrix,
    zLayer: zLayer,
    source: source,
    name: name
  };
}

function readGraphicsTextItem(r) {
  var transformEnd = r.readBigUInt64BE();
  /* Skip everything — we don't import text items */
  var bytesLeft = transformEnd - r.pos;
  if (bytesLeft > 0) r.skip(bytesLeft);
  return {};
}

/* Add peekInt32BE helper */
PurReader.prototype.peekInt32BE = function(offset) {
  return this.buf.readInt32BE(this.pos + (offset || 0));
};


/* ── Buffer.indexOf polyfill for older Node ── */

function indexOf(haystack, needle, fromIndex) {
  if (typeof haystack.indexOf === 'function') {
    return haystack.indexOf(needle, fromIndex);
  }
  /* Manual search */
  for (var i = fromIndex || 0; i <= haystack.length - needle.length; i++) {
    var found = true;
    for (var j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) { found = false; break; }
    }
    if (found) return i;
  }
  return -1;
}


/* ── PureRef 2.x database reader ──
   A PureRef 2.x file is a SQLite database with its first pages replaced by PureRef's own header and a preview picture.
   Every picture is a row of the "images" table (path, format, checksum, then the picture bytes), and a picture bigger
   than one page continues on overflow pages. This reader needs no SQLite library and no valid first page: it walks the
   4096-byte pages, reads every table-leaf cell it can, and rebuilds the pictures from them. Cells cut off by a short
   file are skipped, never guessed. Page numbers inside the file count from one, so page N sits at (N - 1) * 4096. */
function dbVarint(buf, o) {
  var v = 0, i, c;
  for (i = 0; i < 8; i++) {
    c = buf[o + i];
    if (c === undefined) return null;
    v = v * 128 + (c & 0x7f);
    if (!(c & 0x80)) return { v: v, n: i + 1 };
  }
  c = buf[o + 8];
  if (c === undefined) return null;
  return { v: v * 256 + c, n: 9 };
}

function dbSerialSize(t) {
  if (t === 0 || t === 8 || t === 9) return 0;
  if (t <= 4) return t;
  if (t === 5) return 6;
  if (t === 6 || t === 7) return 8;
  if (t >= 12) return t % 2 === 0 ? (t - 12) / 2 : (t - 13) / 2;
  return 0;
}

/* One cell: its column types, and a way to get the whole payload (local part plus overflow pages). */
function dbReadCell(buf, pageStart, cellOffset, P) {
  var o = pageStart + cellOffset, a = dbVarint(buf, o);
  if (!a) return null;
  var b = dbVarint(buf, o + a.n);
  if (!b) return null;
  var plen = a.v, p = o + a.n + b.n;
  var X = P - 35, local;
  if (plen <= X) local = plen;
  else {
    var M = Math.floor((P - 12) * 32 / 255) - 23, K = M + ((plen - M) % (P - 4));
    local = K <= X ? K : M;
  }
  if (plen > 0x7fffffff || p + local > buf.length) return null;
  var hl = dbVarint(buf, p);
  if (!hl || hl.v > local) return null;
  var types = [], q = p + hl.n, end = p + hl.v, sizes = [], total = 0;
  while (q < end) {
    var t = dbVarint(buf, q);
    if (!t) return null;
    types.push(t.v); sizes.push(dbSerialSize(t.v)); total += sizes[sizes.length - 1]; q += t.n;
    if (types.length > 64) return null;
  }
  if (hl.v + total !== plen) return null;
  var ovf = null;
  if (local < plen) {
    if (p + local + 4 > buf.length) return null;
    ovf = buf.readUInt32BE(p + local);
  }
  return { rid: b.v, plen: plen, local: local, p: p, hl: hl.v, types: types, sizes: sizes, ovf: ovf, P: P };
}

function dbPayload(buf, cell) {
  var parts = [buf.slice(cell.p, cell.p + cell.local)], need = cell.plen - cell.local, cur = cell.ovf, seen = {}, P = cell.P, guard = 0;
  while (cur && need > 0 && guard++ < 2000000) {
    if (seen[cur]) return null;
    seen[cur] = 1;
    var o = (cur - 1) * P;
    if (o < 0 || o + P > buf.length + P - 4) return null;
    var take = Math.min(need, P - 4);
    if (o + 4 + take > buf.length) return null;
    parts.push(buf.slice(o + 4, o + 4 + take));
    need -= take;
    cur = buf.readUInt32BE(o);
  }
  return need > 0 ? null : Buffer.concat(parts);
}

function dbColumn(data, cell, i) {
  var off = cell.hl, k;
  for (k = 0; k < i; k++) off += cell.sizes[k];
  return data.slice(off, off + cell.sizes[i]);
}

function dbNumber(data, cell, i) {
  var t = cell.types[i], c = dbColumn(data, cell, i);
  if (t === 8) return 0;
  if (t === 9) return 1;
  if (t >= 1 && t <= 6 && c.length) return c.readIntBE(0, Math.min(6, c.length));
  if (t === 7 && c.length === 8) return c.readDoubleBE(0);
  return null;
}

/* A QTransform as PureRef writes it: 4 bytes of size, 1 byte of flag, then nine big-endian doubles. */
function dbTransform(text) {
  var b = dbTextBytes(text);
  if (b.length < 77 || b.readUInt32BE(0) !== 0x50) return null;
  var m = [], k;
  for (k = 0; k < 9; k++) { m.push(b.readDoubleBE(5 + k * 8)); if (!isFinite(m[k])) return null; }
  return m;
}

/* A value PureRef stored as text instead of bytes comes back UTF-8 encoded, one code point per original byte. */
function dbTextBytes(buf) { return Buffer.from(buf.toString('utf8'), 'latin1'); }

function sniffMime(b) {
  if (b.length > 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
  if (b.length > 8 && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) return 'image/png';
  if (b.length > 6 && b.toString('latin1', 0, 4) === 'GIF8') return 'image/gif';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.length > 2 && b[0] === 0x42 && b[1] === 0x4D) return 'image/bmp';
  return null;
}

function readPurDatabase(buf) {
  var P = 4096, images = [], seenSum = {}, itemRows = [], imgItems = [], pages = Math.floor(buf.length / P) + 1, pg, skipped = 0;
  /* A real SQLite header (inside the file) tells the page size. */
  var magic = Buffer.from('SQLite format 3\u0000', 'latin1'), at = indexOf(buf, magic, 0);
  if (at !== -1 && at + 18 <= buf.length) {
    var ps = buf.readUInt16BE(at + 16);
    if (ps === 1) ps = 65536;
    if (ps >= 512 && ps <= 65536 && (ps & (ps - 1)) === 0) P = ps;
  }
  pages = Math.floor(buf.length / P) + 1;
  for (pg = 0; pg < pages; pg++) {
    var base = pg * P;
    if (base + 8 > buf.length || buf[base] !== 0x0d) continue;
    var n = buf.readUInt16BE(base + 3);
    if (n === 0 || n > 500 || base + 8 + 2 * n > buf.length) continue;
    for (var c = 0; c < n; c++) {
      var co = buf.readUInt16BE(base + 8 + 2 * c);
      if (co < 8 + 2 * n || co >= P) continue;
      var cell = dbReadCell(buf, base, co, P);
      if (!cell) { skipped++; continue; }
      var t = cell.types;
      /* items: parent, id, name, transform, sort_order, z ... ; items_images: image, speed, id, state, image_transform, bounds ... */
      if (t.length >= 5 && cell.plen < 4000) {
        var odd = function(x) { return x >= 13 && x % 2 === 1; };
        var dd = dbPayload(buf, cell);
        if (dd) {
          if (t[1] === 0 && odd(t[3]) && cell.sizes[3] >= 77) {
            var tm = dbTransform(dbColumn(dd, cell, 3).toString('utf8'));
            if (tm) itemRows.push({ id: cell.rid, name: t[2] === 0 ? '' : dbColumn(dd, cell, 2).toString('utf8'), m: tm, z: t.length > 5 ? dbNumber(dd, cell, 5) : null });
          } else if (t[2] === 0 && t[1] !== 0 && odd(t[4]) && cell.sizes[4] >= 77) {
            var im2 = dbTransform(dbColumn(dd, cell, 4).toString('utf8'));
            if (im2) imgItems.push({ id: cell.rid, image: dbNumber(dd, cell, 0), m: im2 });
          }
        }
      }
      /* images: id, source_type, origin, source, format, checksum, data, width, height */
      if (t.length < 7 || cell.plen < 64) continue;
      var isText = function(x) { return x >= 13 && x % 2 === 1; };
      if (!isText(t[2]) || !isText(t[3]) || !isText(t[4]) || !isText(t[5]) || t[6] < 12) continue;
      if (cell.sizes[5] !== 32 || cell.sizes[4] > 8) continue;
      var data = dbPayload(buf, cell);
      if (!data) { skipped++; continue; }
      var sum = dbColumn(data, cell, 5).toString('utf8');
      if (seenSum[sum]) continue;
      var bytes = dbColumn(data, cell, 6);
      var mime = sniffMime(bytes);
      if (!mime && t[6] % 2 === 1) { bytes = dbTextBytes(bytes); mime = sniffMime(bytes); }
      if (!mime) { skipped++; continue; }
      seenSum[sum] = 1;
      var src = dbColumn(data, cell, 3).toString('utf8') || dbColumn(data, cell, 2).toString('utf8');
      var base2 = String(src).split(/[\\/]/).pop().replace(/\.[A-Za-z0-9]{1,5}$/, '');
      images.push({ buf: bytes, mime: mime, name: base2 || 'image', checksum: sum, page: pg, id: cell.rid });
    }
  }
  return { images: images, items: itemRows, imageItems: imgItems, skipped: skipped, pageSize: P };
}


module.exports = { readPurDatabase: readPurDatabase, parsePurFile: parsePurFile, salvagePurFile: salvagePurFile, describePur: describePur, _internals: { gifEnd: gifEnd, jpegEnd: jpegEnd, pngEnd: pngEnd, IMAGE_FORMATS: IMAGE_FORMATS } };
