#!/usr/bin/env node
/* pdf-writer-test.js — src/pdf-writer.js (Export board as PDF). Run: node test/pdf-writer-test.js */
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var P = require('../src/pdf-writer');

/* A tiny but real JPEG header: SOI, one SOF0 frame (width 300, height 200, 3 components), EOI. */
function fakeJpeg(w, h, comps) {
  var sof = [0xFF, 0xC0, 0x00, 8 + comps * 3, 8, h >> 8, h & 255, w >> 8, w & 255, comps];
  for (var i = 0; i < comps; i++) sof.push(i + 1, 0x11, 0);
  return Buffer.from([0xFF, 0xD8].concat(sof, [0xFF, 0xD9]));
}

var info = P.jpegInfo(fakeJpeg(300, 200, 3));
assert.deepStrictEqual(info, { width: 300, height: 200, components: 3 });
assert.deepStrictEqual(P.jpegInfo(fakeJpeg(40, 10, 1)), { width: 40, height: 10, components: 1 });
assert.strictEqual(P.jpegInfo(Buffer.from('not a jpeg')), null);
assert.strictEqual(P.jpegInfo(fakeJpeg(300, 200, 4)), null, 'CMYK is not accepted');
assert.strictEqual(P.jpegToPdf(Buffer.from('nope')), null);

var jpeg = fakeJpeg(300, 200, 3);
var pdf = P.jpegToPdf(jpeg, 'My board');
var text = pdf.toString('latin1');
assert(text.indexOf('%PDF-1.4') === 0, 'header');
assert(/%%EOF\n$/.test(text), 'trailer');
assert(text.indexOf('/MediaBox [0 0 225 150]') !== -1, 'page is the picture size in points (300x200 px at 0.75)');
assert(text.indexOf('/Filter /DCTDecode') !== -1 && text.indexOf('/Width 300 /Height 200') !== -1);
assert(text.indexOf('/Title (My board)') !== -1);

/* Every xref offset points at the right object. */
var xrefAt = parseInt(/startxref\n(\d+)\n/.exec(text)[1], 10);
assert(text.slice(xrefAt, xrefAt + 4) === 'xref', 'startxref points at xref');
var lines = text.slice(xrefAt).split('\n').slice(3, 9);
for (var n = 1; n <= 6; n++) {
  var off = parseInt(lines[n - 1].slice(0, 10), 10);
  assert.strictEqual(text.slice(off, off + (n + ' 0 obj').length), n + ' 0 obj', 'object ' + n + ' offset');
}

/* The JPEG bytes are inside untouched, and the stream length is honest. */
var at = pdf.indexOf(jpeg);
assert(at > 0, 'jpeg bytes are embedded unchanged');
assert(text.indexOf('/Length ' + jpeg.length + ' >>') !== -1);

/* A huge picture is scaled down to the PDF page limit. */
var big = P.jpegToPdf(fakeJpeg(30000, 20000, 3)).toString('latin1');
var m = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(big);
assert(parseFloat(m[1]) <= 14400 && parseFloat(m[2]) <= 14400, 'page capped at 14400 points');

/* Unsafe characters never reach the title. */
assert(P.jpegToPdf(jpeg, 'a) /Evil (b').toString('latin1').indexOf('/Title (a Evil b)') !== -1);

console.log('pdf-writer-test: all passed');
