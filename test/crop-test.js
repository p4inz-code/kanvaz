#!/usr/bin/env node
/* crop-test.js — src/crop-utils.js (issue 26, the non-destructive crop tool).

   Pure geometry, so the real production module is required directly, the same
   way cards-color-utils is tested. Covers the four crop invariants, null on
   garbage input, the CSS view box, the cropped pixel size, the export source
   rectangle, the eyedropper's draw rectangle and the drag maths.
   Run: node test/crop-test.js */
var assert = require('assert');
var C = require('../src/crop-utils');

function approx(a, b, msg) { assert(Math.abs(a - b) < 1e-6, (msg || '') + ' (' + a + ' vs ' + b + ')'); }

function testSanitize() {
  assert.deepStrictEqual(C.sanitize({ x: 0.1, y: 0.2, w: 0.5, h: 0.4 }), { x: 0.1, y: 0.2, w: 0.5, h: 0.4 });
  /* No crop, or a crop of the whole picture, is null. */
  assert.strictEqual(C.sanitize(null), null);
  assert.strictEqual(C.sanitize(undefined), null);
  assert.strictEqual(C.sanitize({ x: 0, y: 0, w: 1, h: 1 }), null);
  /* Garbage is dropped, not repaired. */
  var bad = [
    'crop', 42, [], {}, { x: 0.1 },
    { x: NaN, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: Infinity, w: 0.5, h: 0.5 },
    { x: '0.1', y: 0, w: 0.5, h: 0.5 },
    { x: -0.2, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: -0.2, w: 0.5, h: 0.5 },
    { x: 0, y: 0, w: 0, h: 0.5 }, { x: 0, y: 0, w: 0.5, h: -1 },
    { x: 0.6, y: 0, w: 0.6, h: 0.5 }, { x: 0, y: 0.7, w: 0.5, h: 0.5 },
    { x: 0, y: 0, w: 2, h: 2 }
  ];
  for (var i = 0; i < bad.length; i++) assert.strictEqual(C.sanitize(bad[i]), null, 'should drop ' + JSON.stringify(bad[i]));
  /* Float noise at the edge is tolerated. */
  var edge = C.sanitize({ x: 0.5, y: 0, w: 0.5 + 1e-9, h: 0.5 });
  assert(edge && edge.x + edge.w <= 1);
}

function testIsWholePicture() {
  assert.strictEqual(C.isWholePicture({ x: 0, y: 0, w: 1, h: 1 }), true);
  assert.strictEqual(C.isWholePicture({ x: 0, y: 0, w: 0.99, h: 1 }), false);
  assert.strictEqual(C.isWholePicture({ x: 0.9, y: 0, w: 0.9, h: 1 }), false);
  assert.strictEqual(C.isWholePicture(null), false);
  assert.strictEqual(C.isWholePicture('x'), false);
  assert.strictEqual(C.isWholePicture({ x: 0, y: 0, w: 2, h: 2 }), false);
}

function testViewBoxCss() {
  assert.strictEqual(C.viewBoxCss(null), '');
  assert.strictEqual(C.viewBoxCss({ x: 0, y: 0, w: 1, h: 1 }), '');
  assert.strictEqual(C.viewBoxCss({ x: 0.1, y: 0.2, w: 0.5, h: 0.5 }), 'inset(20% 40% 30% 10%)');
  assert.strictEqual(C.viewBoxCss({ x: 0.25, y: 0, w: 0.75, h: 1 }), 'inset(0% 0% 0% 25%)');
  assert.strictEqual(C.viewBoxCss('nonsense'), '');
}

function testSizes() {
  assert.deepStrictEqual(C.croppedSize(1000, 800, null), { w: 1000, h: 800 });
  assert.deepStrictEqual(C.croppedSize(1000, 800, { x: 0.1, y: 0.1, w: 0.5, h: 0.25 }), { w: 500, h: 200 });
  assert.deepStrictEqual(C.croppedSize(0, 800, { x: 0.1, y: 0.1, w: 0.5, h: 0.25 }), { w: 0, h: 0 });
  assert.strictEqual(C.sizeLabel(1000, 800, { x: 0.1, y: 0.1, w: 0.5, h: 0.25 }), '500 × 200');
  /* The smallest crop never collapses to zero pixels. */
  var tiny = C.croppedSize(100, 100, { x: 0, y: 0, w: 0.001, h: 0.001 });
  assert(tiny.w >= 1 && tiny.h >= 1);
}

function testSourceRect() {
  assert.deepStrictEqual(C.sourceRect(640, 480, null), { sx: 0, sy: 0, sw: 640, sh: 480 });
  assert.deepStrictEqual(C.sourceRect(1000, 800, { x: 0.1, y: 0.25, w: 0.5, h: 0.5 }), { sx: 100, sy: 200, sw: 500, sh: 400 });
  /* Rounding never reads past the picture. */
  var r = C.sourceRect(101, 101, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
  assert(r.sx + r.sw <= 101 && r.sy + r.sh <= 101);
}

function testFullDrawRect() {
  /* With no crop this is plain cover / contain math. */
  var cover = C.fullDrawRect(200, 100, 400, 400, 'cover', null);
  approx(cover.w, 200); approx(cover.h, 200); approx(cover.x, 0); approx(cover.y, -50);
  var contain = C.fullDrawRect(200, 100, 400, 400, 'contain', null);
  approx(contain.w, 100); approx(contain.h, 100); approx(contain.x, 50); approx(contain.y, 0);
  /* A crop of the right half: the picture is shifted left by the cropped-off part. */
  var half = C.fullDrawRect(200, 400, 400, 400, 'cover', { x: 0.5, y: 0, w: 0.5, h: 1 });
  approx(half.w, 400); approx(half.h, 400);
  approx(half.x, -200); approx(half.y, 0);
}

function testDrag() {
  var r = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 };
  /* Move stays inside the picture. */
  var moved = C.dragRect(r, 'move', 1, 1);
  approx(moved.x, 0.6); approx(moved.y, 0.6); approx(moved.w, 0.4); approx(moved.h, 0.4);
  var back = C.dragRect(r, 'move', -1, -1);
  approx(back.x, 0); approx(back.y, 0);
  /* Corner resize, free proportion. */
  var se = C.dragRect(r, 'se', 0.1, 0.3);
  approx(se.x, 0.2); approx(se.y, 0.2); approx(se.w, 0.5); approx(se.h, 0.7);
  var nw = C.dragRect(r, 'nw', -0.1, -0.1);
  approx(nw.x, 0.1); approx(nw.y, 0.1); approx(nw.w, 0.5); approx(nw.h, 0.5);
  /* Edges move one side only. */
  var e = C.dragRect(r, 'e', 0.1, 0.9);
  approx(e.x, 0.2); approx(e.w, 0.5); approx(e.y, 0.2); approx(e.h, 0.4);
  /* A side cannot cross the other or leave the picture. */
  var crush = C.dragRect(r, 'w', 5, 0);
  assert(crush.w >= C.MIN_FRACTION - 1e-9);
  var out = C.dragRect(r, 'se', 5, 5);
  approx(out.x + out.w, 1); approx(out.y + out.h, 1);
  /* Every result is a valid crop or the whole picture. */
  var handles = ['move', 'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  var deltas = [-2, -0.3, 0, 0.17, 3];
  for (var h = 0; h < handles.length; h++) {
    for (var a = 0; a < deltas.length; a++) {
      for (var b = 0; b < deltas.length; b++) {
        var o = C.dragRect(r, handles[h], deltas[a], deltas[b]);
        assert(o.x >= 0 && o.y >= 0 && o.w >= C.MIN_FRACTION - 1e-9 && o.h >= C.MIN_FRACTION - 1e-9 && o.x + o.w <= 1 + 1e-9 && o.y + o.h <= 1 + 1e-9, handles[h] + ' ' + deltas[a] + ',' + deltas[b]);
      }
    }
  }
}

function testRectFromPoints() {
  var r = C.rectFromPoints(0.8, 0.1, 0.3, 0.6);
  approx(r.x, 0.3); approx(r.y, 0.1); approx(r.w, 0.5); approx(r.h, 0.5);
  var clamped = C.rectFromPoints(-1, -1, 2, 2);
  approx(clamped.x, 0); approx(clamped.w, 1); approx(clamped.h, 1);
}

/* The persistence whitelist and load sanitiser live in cards.js, which needs a
   browser. This checks the contract they rely on: a saved crop survives a JSON
   round trip unchanged, and a hand-edited bad crop is dropped on load. */
function testRoundTrip() {
  var saved = JSON.parse(JSON.stringify({ crop: { x: 0.125, y: 0.25, w: 0.5, h: 0.375 } }));
  assert.deepStrictEqual(C.sanitize(saved.crop), { x: 0.125, y: 0.25, w: 0.5, h: 0.375 });
  var tampered = JSON.parse('{"crop":{"x":0.9,"y":0,"w":0.9,"h":1,"extra":"<script>"}}');
  assert.strictEqual(C.sanitize(tampered.crop), null);
  /* Unknown extra fields are never carried into the cleaned crop. */
  var clean = C.sanitize({ x: 0.1, y: 0.1, w: 0.5, h: 0.5, extra: 'x' });
  assert.deepStrictEqual(Object.keys(clean).sort(), ['h', 'w', 'x', 'y']);
}

function testShift() {
  /* Issue 46: crop the left quarter and the top fifth off a 400 x 300 card. The card must move by
     100 and 60, and the kept part then sits at the same place on the board. */
  var m = C.shiftForCrop(null, { x: 0.25, y: 0.2, w: 0.75, h: 0.8 }, 400, 300);
  assert.strictEqual(m.dx, 100); assert.ok(Math.abs(m.dy - 60) < 1e-9);
  /* Cropping from the right or bottom moves nothing. */
  var r = C.shiftForCrop(null, { x: 0, y: 0, w: 0.5, h: 0.5 }, 400, 300);
  assert.strictEqual(r.dx, 0); assert.strictEqual(r.dy, 0);
  /* A second crop inside the first is measured from the first. */
  var s = C.shiftForCrop({ x: 0.25, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.25, h: 1 }, 200, 300);
  assert.strictEqual(s.dx, 100); assert.strictEqual(s.dy, 0);
  /* Clearing the crop moves the card back by what was cut. */
  var c = C.shiftForCrop({ x: 0.25, y: 0.2, w: 0.75, h: 0.8 }, null, 300, 240);
  assert.strictEqual(c.dx, -100); assert.ok(Math.abs(c.dy + 60) < 1e-9);
}

testShift();
testSanitize();
testIsWholePicture();
testViewBoxCss();
testSizes();
testSourceRect();
testFullDrawRect();
testDrag();
testRectFromPoints();
testRoundTrip();
console.log('crop-test: all passed');
