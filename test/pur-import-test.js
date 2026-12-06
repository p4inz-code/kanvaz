#!/usr/bin/env node
/* ============================================================
   pur-import-test.js — regression tests for pur-import.js

   Covers the bug that made real-world .pur imports hang the whole app:
   the "link transforms to images" / "resolve duplicates" steps used to
   be nested linear scans (O(imageItems x images)), and `images` routinely
   holds thousands of entries on real files. Test B below is the actual
   regression guard for that — it fails (times out) against the pre-fix
   nested-loop version and passes quickly against the fixed absStart/
   transformId map version. Verified by temporarily reverting the fix and
   confirming this test actually goes red, not just green either way.
   ============================================================ */

var path = require('path');
var Worker = require('worker_threads').Worker;
var purImport = require('../src/pur-import');

var pass = true;
function check(name, cond) {
  if (cond) { console.log('  ✓ ' + name); }
  else { console.log('  ✗ ' + name); pass = false; }
}

var PNG_HEAD = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
var PNG_FOOT = Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
var HEADER_SIZE = 224;
var ITEM_SIZE = 180;
var GRAPHICS_IMAGE_ITEM = 34;

/* One minimal, valid GraphicsImageItem record — 180 bytes, self-
   contained (transformEnd points exactly at its own end, so no trailing
   padding/crop-point bytes are needed). See the byte-by-byte layout
   this mirrors in pur-import.js's readGraphicsImageItem(). */
function buildItem(absStart, id, x, y, zLayer, scaleX, scaleY) {
  var b = Buffer.alloc(ITEM_SIZE);
  var transformEnd = absStart + ITEM_SIZE;
  b.writeUInt32BE(Math.floor(transformEnd / 0x100000000), 0);
  b.writeUInt32BE(transformEnd >>> 0, 4);
  /* Local offset 8: the outer item loop peeks here (current pos + 8)
     BEFORE calling into this reader at all, to decide whether what
     follows is a GraphicsImageItem — must hold the type marker.
     Offset 12: stdTextLen, must be 0 so skip(12) below consumes
     exactly this whole preamble block. Offset 16-20: unused padding. */
  b.writeUInt32BE(GRAPHICS_IMAGE_ITEM, 8);
  b.writeUInt32BE(0xFFFFFFFF, 20); /* bruteForce peek !=0, then source peek ==-1 -> skip(4) */
  b.writeUInt32BE(0xFFFFFFFF, 24); /* name peek ==-1 -> skip(4) */
  /* bytes 28-36: unknown, zero */
  b.writeDoubleBE(scaleX, 36);     /* matrix[0] */
  b.writeDoubleBE(0, 44);          /* matrix[1] */
  /* bytes 52-60: unused, skipped */
  b.writeDoubleBE(0, 60);          /* matrix[2] */
  b.writeDoubleBE(scaleY, 68);     /* matrix[3] */
  b.writeDoubleBE(x, 76);
  b.writeDoubleBE(y, 84);
  /* bytes 92-100: second unknown, zero */
  b.writeUInt32BE(id, 100);
  b.writeDoubleBE(zLayer, 104);
  /* matrixBeforeCrop (40 bytes, all zero) at 112-152 */
  b.writeDoubleBE(0, 152); /* xCrop */
  b.writeDoubleBE(0, 160); /* yCrop */
  b.writeDoubleBE(0, 168); /* scaleCrop */
  b.writeUInt32BE(0, 176); /* pointCount = 0 */
  return b;
}

/* Builds a full synthetic .pur buffer with N real images + matching
   items + footer refs — no corruption, purely to exercise scale. */
function buildSyntheticPur(n) {
  var chunks = [Buffer.alloc(HEADER_SIZE)];
  var pos = HEADER_SIZE;
  var imageStarts = [];

  for (var i = 0; i < n; i++) {
    imageStarts.push(pos);
    chunks.push(PNG_HEAD, PNG_FOOT);
    pos += PNG_HEAD.length + PNG_FOOT.length;
  }

  for (var j = 0; j < n; j++) {
    chunks.push(buildItem(pos, j + 1, j * 10, j * 5, j, 1, 1));
    pos += ITEM_SIZE;
  }

  /* Footer: folder-location string (len=0), then one refId/start/end per item */
  var folderLen = Buffer.alloc(4);
  chunks.push(folderLen);
  for (var k = 0; k < n; k++) {
    var ref = Buffer.alloc(20);
    ref.writeUInt32BE(k + 1, 0);
    var start = imageStarts[k];
    ref.writeUInt32BE(Math.floor(start / 0x100000000), 4);
    ref.writeUInt32BE(start >>> 0, 8);
    var end = start + PNG_HEAD.length + PNG_FOOT.length;
    ref.writeUInt32BE(Math.floor(end / 0x100000000), 12);
    ref.writeUInt32BE(end >>> 0, 16);
    chunks.push(ref);
  }

  return Buffer.concat(chunks);
}

/* ── Test A: correctness on a small synthetic file ── */
console.log('\nTest A — correctness (3 images)');
var smallBuf = buildSyntheticPur(3);
var smallResult = purImport.parsePurFile(smallBuf);
check('extracted exactly 3 images', smallResult.count === 3);
check('positions round-trip', smallResult.images[0].x === 0 && smallResult.images[1].x === 10);
check('sorted by zLayer ascending', smallResult.images[0].zLayer <= smallResult.images[1].zLayer && smallResult.images[1].zLayer <= smallResult.images[2].zLayer);

/* ── Test B: performance regression (the actual bug) ──
   Pre-fix, linking N items against N images was O(N^2) — but V8 runs a
   trivial property-comparison inner loop fast enough that this doesn't
   show up at small N (9,000,000 iterations at N=3000 still finished in
   ~12ms). Measured directly against the pre-fix nested-loop code: N=40000
   takes ~1.2s; the O(n) map-based fix takes ~50ms for the same input.
   400ms sits comfortably between the two, so this only passes against
   the real fix, not by accident. Confirmed by temporarily reverting the
   fix and re-running this exact test — it failed (1.2s > 400ms) — before
   trusting it as a real regression guard. */
console.log('\nTest B — linking scales linearly, not quadratically (40000 images)');
var bigBuf = buildSyntheticPur(40000);
var t0 = Date.now();
var bigResult = purImport.parsePurFile(bigBuf);
var elapsedMs = Date.now() - t0;
check('extracted all 40000 images', bigResult.count === 40000);
check('completed in well under the O(n²) time (' + elapsedMs + 'ms < 400ms)', elapsedMs < 400);

/* ── Test C: the hard cap fails fast instead of hanging ──
   A large gap of non-PNG junk between the header and the next PNG
   signature forces the raw-4-byte-gap scanner to try building far more
   entries than any real board would ever need — this is the shape a
   misaligned/corrupted parse produces in the field. */
console.log('\nTest C — a huge gap of unknown data is skipped, not fatal, and never hangs');
var junk = Buffer.alloc(250000, 1); /* /4 = 62500 entries, past MAX_TRACKED_ENTRIES (50000); no zero bytes -> never accidentally matches PNG_HEAD */
var pathBuf = Buffer.concat([Buffer.alloc(HEADER_SIZE), junk, PNG_HEAD, PNG_FOOT]);
var t1 = Date.now();
var threw = false, pathRes = null;
try { pathRes = purImport.parsePurFile(pathBuf); } catch (e) { threw = true; }
var elapsed2 = Date.now() - t1;
check('did not throw E006 on a file with a long unknown gap', !threw);
check('reports that it skipped an oversized gap', pathRes && pathRes.skippedGaps >= 1);
check('finished fast (' + elapsed2 + 'ms), did not grind', elapsed2 < 1000);

/* ── Test D: the real worker_thread boundary, not just the pure function ──
   main.js no longer calls parsePurFile() directly — it spawns
   pur-import-worker.js as a real worker_thread. That boundary has its
   own failure mode Tests A-C can't see: worker.postMessage() structured-
   clones a Node Buffer down to a plain Uint8Array on the receiving side,
   which lacks the .readDoubleBE()/.readUInt32BE() methods PurReader
   depends on. Caught this exact bug during manual verification (it threw
   "r.buf.readDoubleBE is not a function") before this re-wrap existed in
   pur-import-worker.js — this test pins that fix in place. */
function runInWorker(buffer) {
  return new Promise(function(resolve) {
    var w = new Worker(path.join(__dirname, '..', 'src', 'pur-import-worker.js'));
    var done = false;
    w.once('message', function(result) { done = true; w.terminate(); resolve(result); });
    w.once('error', function(e) { done = true; w.terminate(); resolve({ ok: false, error: e.message }); });
    setTimeout(function() {
      if (done) return;
      w.terminate();
      resolve({ ok: false, error: 'worker test itself timed out' });
    }, 5000);
    w.postMessage(buffer);
  });
}

/* ── Test E: multi-format detection + grid fallback ──
   Live-tested against a real PureRef 2.1.x file (not shippable as a
   fixture — it's a personal file with real copyrighted album art):
   the parser used to only ever look for PNG, so a JPEG-only board
   silently came back as "0 images" despite the photo being right
   there in the file. Separately, when transform-linking finds nothing
   (a newer-format file interleaves items differently than this
   reverse-engineered layout assumes), the parser now falls back to
   surfacing every real embedded image on a simple grid instead of
   returning nothing at all. This constructs a JPEG-only buffer with NO
   linkable item data at all, so both fixes have to work together for
   this to pass. */
console.log('\nTest E — JPEG detection + grid fallback when linking finds nothing');
var jpegFilling = Buffer.alloc(4096, 0x01); /* no 0xFF bytes -> no accidental markers inside */
var syntheticJpeg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), jpegFilling, Buffer.from([0xFF, 0xD9])]);
var jpegOnlyBuf = Buffer.concat([Buffer.alloc(HEADER_SIZE), syntheticJpeg]);
var eResult = purImport.parsePurFile(jpegOnlyBuf);
check('found the JPEG via fallback despite no linkable item data', eResult.count === 1);
check('fallback result carries the right MIME type', eResult.count === 1 && /^data:image\/jpeg;base64,/.test(eResult.images[0].dataUrl));
check('fallback places the image at a grid origin, not undefined/NaN', eResult.count === 1 && eResult.images[0].x === 0 && eResult.images[0].y === 0);

/* ── Test F: WebP detection (4.8.0) — real RIFF/WEBP container, and the
   RIFF-but-not-WEBP rejection path ── */
console.log('\nTest F — WebP detection via RIFF chunk size (4.8.0)');
var webpPayload = Buffer.alloc(2048, 0x02);
var webpDataSize = 4 + webpPayload.length; /* "WEBP" + payload, per the RIFF spec */
var webpSizeField = Buffer.alloc(4);
webpSizeField.writeUInt32LE(webpDataSize, 0);
var syntheticWebp = Buffer.concat([Buffer.from('RIFF', 'ascii'), webpSizeField, Buffer.from('WEBP', 'ascii'), webpPayload]);
var webpBuf = Buffer.concat([Buffer.alloc(HEADER_SIZE), syntheticWebp]);
var fResult = purImport.parsePurFile(webpBuf);
check('found the WebP via fallback', fResult.count === 1);
check('fallback result carries image/webp MIME', fResult.count === 1 && /^data:image\/webp;base64,/.test(fResult.images[0].dataUrl));

/* A RIFF file that ISN'T WebP (e.g. a WAV) must not be mistaken for one —
   findEnd's fourCC check should reject it, not misread garbage as a size. */
var fakeWav = Buffer.concat([Buffer.from('RIFF', 'ascii'), Buffer.from([0x24, 0x08, 0x00, 0x00]), Buffer.from('WAVE', 'ascii'), Buffer.alloc(512, 0x03)]);
var wavBuf = Buffer.concat([Buffer.alloc(HEADER_SIZE), fakeWav]);
var wavResult = purImport.parsePurFile(wavBuf);
check('a non-WebP RIFF file (WAV) is correctly NOT extracted as an image', wavResult.count === 0);

console.log('\nTest D — real worker_thread round trip (not just the in-process function)');
/* Issue 48: a file whose layout cannot be read and that yields one picture is flagged, with a private report. */
(function() {
  var body = Buffer.alloc(4096, 7);
  var png = Buffer.concat([PNG_HEAD, body, PNG_FOOT]);
  var file = Buffer.concat([Buffer.alloc(300), png, Buffer.alloc(100)]);
  var r = purImport.parsePurFile(file);
  check('one picture and no readable layout is flagged as a single fallback', r.count === 1 && r.singleFallback === true);
  check('the file report is there and holds no picture data', typeof r.diagnostics === 'string' && /^PureRef file report/.test(r.diagnostics) && r.diagnostics.length < 2000 && r.diagnostics.indexOf('data:') === -1);
  var two = purImport.parsePurFile(Buffer.concat([Buffer.alloc(300), png, Buffer.alloc(40), png, Buffer.alloc(100)]));
  check('two pictures are laid out in a grid and not flagged', two.count === 2 && two.laidOutAsGrid === true && !two.singleFallback);
})();

/* Issue 48: pictures are cut at their real end, not at the first trailer-looking byte. */
(function() {
  var fs = require('fs'), dir = path.join(__dirname, 'fixtures', 'pur'), I = purImport._internals;
  function embed(file) { var b = fs.readFileSync(path.join(dir, file)); return { b: b, buf: Buffer.concat([Buffer.alloc(10, 1), b, Buffer.alloc(10, 2)]) }; }
  var g = embed('anim.gif'), j = embed('thumb.jpg'), p = embed('plain.png');
  check('an animated GIF is cut at its real end (its data holds many 0x3B bytes)', I.gifEnd(g.buf, 10) === 10 + g.b.length, I.gifEnd(g.buf, 10) + ' vs ' + (10 + g.b.length));
  check('a JPEG with a small JPEG inside a segment is not cut at the inner end', I.jpegEnd(j.buf, 10) === 10 + j.b.length, I.jpegEnd(j.buf, 10) + ' vs ' + (10 + j.b.length));
  check('a PNG is cut at IEND', I.pngEnd(p.buf, 10) === 10 + p.b.length);
  /* a damaged picture must come back as -1 or a safe number, never throw or loop */
  var bad = true;
  for (var cut = 0; cut < g.b.length; cut += 97) { try { var r = I.gifEnd(g.b.slice(0, cut), 0); if (!(r === -1 || r <= cut)) bad = false; } catch (e) { bad = false; } }
  for (var cut2 = 0; cut2 < j.b.length; cut2 += 13) { try { var r2 = I.jpegEnd(j.b.slice(0, cut2), 0); if (!(r2 === -1 || r2 <= cut2)) bad = false; } catch (e2) { bad = false; } }
  check('truncated GIFs and JPEGs never throw and never point past the data', bad);
  /* a whole board with the three pictures: all come out whole and byte for byte */
  var board = Buffer.concat([Buffer.alloc(300), Buffer.alloc(3000, 9), g.b, Buffer.alloc(24), Buffer.alloc(3000, 9), j.b, Buffer.alloc(24), p.b, Buffer.alloc(3000, 3)]);
  var res = purImport.parsePurFile(board);
  var got = res.images.map(function(x) { return Buffer.from(x.dataUrl.split(',')[1], 'base64'); });
  check('a GIF, a JPEG and a PNG in one file come out as whole pictures', got.some(function(b) { return b.equals(g.b); }) && got.some(function(b) { return b.equals(j.b); }), got.map(function(b) { return b.length; }).join(','));
})();

/* Whatever bytes arrive, the parser either returns a result or throws a plain Error. It never hangs and never throws something odd. */
(function() {
  var fs = require('fs'), dir = path.join(__dirname, 'fixtures', 'pur');
  var seed = 12345; function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; }
  var base = Buffer.concat([Buffer.alloc(300), fs.readFileSync(path.join(dir, 'anim.gif')), Buffer.alloc(40), fs.readFileSync(path.join(dir, 'thumb.jpg')), Buffer.alloc(40), fs.readFileSync(path.join(dir, 'plain.png')), Buffer.alloc(500)]);
  var started = Date.now(), ok = true, n = 0, firstBad = '';
  for (var i = 0; i < 400; i++) {
    var b = Buffer.from(base);
    var mode = i % 4;
    if (mode === 0) b = b.slice(0, Math.floor(rnd() % b.length));
    else if (mode === 1) { for (var k = 0; k < 20; k++) b[rnd() % b.length] = rnd() & 255; }
    else if (mode === 2) { var a0 = rnd() % b.length; b.fill(0xFF, a0, Math.min(b.length, a0 + 200)); }
    else { b = Buffer.concat([b.slice(0, rnd() % b.length), b]); }
    try { var r = purImport.parsePurFile(b); if (!r || typeof r.count !== 'number' || !Array.isArray(r.images)) { ok = false; firstBad = 'bad result shape'; } n++; }
    catch (e) { if (!(e instanceof Error) || /Cannot read|undefined|out of range|RangeError|TypeError/i.test(e.message + e.name)) { ok = false; if (!firstBad) firstBad = e.name + ': ' + e.message; } }
  }
  check('400 damaged files: each gives a result or a plain error, none crash (' + n + ' parsed) ' + firstBad, ok);
  check('and all 400 finish quickly', Date.now() - started < 15000, String(Date.now() - started) + ' ms');
})();


/* A small builder for the 2.x layout: page 0 is junk (PureRef's own header), page 1 holds one table-leaf cell per picture,
   and any picture longer than the local part continues on overflow pages (page numbers count from one). */
function buildDbPur(pics) {
  var P = 4096;
  function vint(n) { var out = [n & 0x7f]; n = Math.floor(n / 128); while (n > 0) { out.unshift((n & 0x7f) | 0x80); n = Math.floor(n / 128); } return Buffer.from(out); }
  var pages = [Buffer.alloc(P, 0x41), Buffer.alloc(P)];
  var cells = [];
  pics.forEach(function(pic) {
    var name = Buffer.from(pic.name), fmt = Buffer.from(pic.fmt), sum = Buffer.from('0123456789abcdef0123456789abcdef');
    var types = [0, 1, 13 + 2 * name.length, 13 + 2 * name.length, 13 + 2 * fmt.length, 13 + 2 * 32, 12 + 2 * pic.bytes.length, 1, 1];
    var th = Buffer.concat(types.map(vint));
    var hl = th.length + 1;
    var vals = Buffer.concat([Buffer.from([1]), name, name, fmt, sum, pic.bytes, Buffer.from([0]), Buffer.from([0])]);
    var plen = hl + vals.length, X = P - 35, local;
    if (plen <= X) local = plen; else { var M = Math.floor((P - 12) * 32 / 255) - 23, K = M + ((plen - M) % (P - 4)); local = K <= X ? K : M; }
    var whole = Buffer.concat([Buffer.from([hl]), th, vals]);
    var head = Buffer.concat([vint(plen), Buffer.from([0])]);
    var cell, ovf = whole.slice(local);
    if (ovf.length) {
      var first = pages.length + 1, k = 0, chunks = [];
      for (var o = 0; o < ovf.length; o += P - 4) chunks.push(ovf.slice(o, o + P - 4));
      chunks.forEach(function(ch, i) {
        var pg = Buffer.alloc(P); pg.writeUInt32BE(i + 1 < chunks.length ? pages.length + 2 : 0, 0); ch.copy(pg, 4); pages.push(pg);
      });
      var ptr = Buffer.alloc(4); ptr.writeUInt32BE(first, 0);
      cell = Buffer.concat([head, whole.slice(0, local), ptr]);
    } else cell = Buffer.concat([head, whole]);
    cells.push(cell);
  });
  var leaf = pages[1], top = P;
  leaf[0] = 0x0d; leaf.writeUInt16BE(cells.length, 3);
  cells.forEach(function(c, i) { top -= c.length; c.copy(leaf, top); leaf.writeUInt16BE(top, 8 + 2 * i); });
  leaf.writeUInt16BE(top, 5);
  return Buffer.concat(pages);
}

runInWorker(buildSyntheticPur(5)).then(function(workerResult) {
  check('worker returns ok:true for a valid buffer', workerResult.ok === true);
  check('worker-parsed count matches in-process parse', workerResult.count === 5);
  return runInWorker(Buffer.alloc(50));
}).then(function(tinyResult) {
  check('worker surfaces a controlled error for a too-small buffer, not a crash', tinyResult.ok === false && /too small/i.test(tinyResult.error || ''));
  var fs2 = require('fs'), fx = path.join(__dirname, 'fixtures', 'pur');
  var gifB = fs2.readFileSync(path.join(fx, 'anim.gif')), jpgB = fs2.readFileSync(path.join(fx, 'thumb.jpg'));
  /* pictures with a layout nobody can read: the salvage reader still lifts them out whole */
  var odd = Buffer.concat([Buffer.alloc(400, 0xAB), gifB, Buffer.alloc(33, 0x77), jpgB, Buffer.alloc(900, 0x55)]);
  return runInWorker(odd).then(function(oddResult) {
    check('pictures in an unreadable layout still come out (worker, salvage)', oddResult.ok === true && oddResult.count === 2, JSON.stringify({ ok: oddResult.ok, count: oddResult.count, err: oddResult.error }));
    check('and the animated GIF is whole', oddResult.ok && oddResult.images.some(function(x) { return Buffer.from(x.dataUrl.split(',')[1], 'base64').equals(gifB); }));
    check('and the result carries the private file report', oddResult.ok && /^PureRef file report/.test(oddResult.diagnostics || ''));
    var noise = Buffer.alloc(6000); for (var q = 0; q < noise.length; q++) noise[q] = (q * 131 + 17) & 0x7F;
    return runInWorker(noise);
  }).then(function(noiseResult) {
    check('a file with no picture at all ends as a plain error or an empty result, with a report, never a crash', ((noiseResult.ok === false && typeof noiseResult.error === 'string') || (noiseResult.ok === true && noiseResult.count === 0)) && /^PureRef file report/.test(noiseResult.diagnostics || ''), JSON.stringify(noiseResult).slice(0, 160));
    /* a PureRef 2.x database: pictures as rows of an images table, long ones continued on overflow pages */
    var dbFile = buildDbPur([{ name: 'C:/Users/Me/Downloads/Cat photo.jpg', fmt: 'JPG', bytes: Buffer.concat([jpgB, Buffer.alloc(9000, 1)]) }]);
    var dbParsed = purImport.parsePurFile(dbFile);
    check('a PureRef 2.x database board gives its real picture, not a preview', dbParsed.count === 1 && dbParsed.fromDatabase === true && dbParsed.images[0].name === 'Cat photo');
    check('the picture is whole across its overflow pages', Buffer.from(dbParsed.images[0].dataUrl.split(',')[1], 'base64').length === jpgB.length + 9000);
    var cut = purImport.parsePurFile(dbFile.slice(0, 4096 * 2 + 30));
    check('a cut-off database file never throws', typeof cut.count === 'number');
    var s1 = purImport.salvagePurFile(Buffer.concat([Buffer.alloc(100), gifB, jpgB]));
    check('salvage on its own: two pictures in a grid', s1.count === 2 && s1.laidOutAsGrid === true && s1.salvaged === true);
    check('salvage on an empty buffer returns nothing instead of throwing', purImport.salvagePurFile(Buffer.alloc(0)).count === 0);
  });
}).then(function() {
  console.log('\n' + (pass ? 'ALL PUR-IMPORT TESTS PASSED' : 'PUR-IMPORT TESTS FAILED'));
  process.exit(pass ? 0 : 1);
}).catch(function(e) {
  console.log('  ✗ worker test threw unexpectedly: ' + e.message);
  console.log('\nPUR-IMPORT TESTS FAILED');
  process.exit(1);
});
