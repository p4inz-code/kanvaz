#!/usr/bin/env node
/* wheel-utils-test.js — src/wheel-utils.js. Run: node test/wheel-utils-test.js */
var assert = require('assert');
var W = require('../src/wheel-utils');

function ev(o) {
  var e = { deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false };
  for (var k in o) e[k] = o[k];
  return e;
}

/* A notched mouse wheel zooms. */
assert.strictEqual(W.classify(ev({ deltaY: 100 }), 'auto'), 'zoom', 'Windows notch');
assert.strictEqual(W.classify(ev({ deltaY: -120 }), 'auto'), 'zoom', 'Windows notch, other direction');
assert.strictEqual(W.classify(ev({ deltaY: 3, deltaMode: 1 }), 'auto'), 'zoom', 'line mode wheel (Firefox style)');
assert.strictEqual(W.classify(ev({ deltaY: 200 }), 'auto'), 'zoom', 'a fast double notch');

/* A trackpad two-finger scroll pans. */
assert.strictEqual(W.classify(ev({ deltaY: 4 }), 'auto'), 'pan', 'small whole delta');
assert.strictEqual(W.classify(ev({ deltaY: 12.5 }), 'auto'), 'pan', 'fractional delta');
assert.strictEqual(W.classify(ev({ deltaX: 6, deltaY: 2 }), 'auto'), 'pan', 'diagonal swipe');
assert.strictEqual(W.classify(ev({ deltaX: 15 }), 'auto'), 'pan', 'sideways swipe');
assert.strictEqual(W.classify(ev({ deltaY: 30 }), 'auto'), 'pan', 'medium whole delta from a trackpad');

/* A pinch (Chromium sets ctrlKey) and Ctrl/Cmd + scroll always zoom, even with tiny deltas. */
assert.strictEqual(W.classify(ev({ deltaY: 1.5, ctrlKey: true }), 'auto'), 'zoom', 'pinch');
assert.strictEqual(W.classify(ev({ deltaY: 4, metaKey: true }), 'auto'), 'zoom', 'Cmd + scroll');
assert.strictEqual(W.classify(ev({ deltaY: 100, ctrlKey: true }), 'auto'), 'zoom', 'Ctrl + wheel');

/* Shift + wheel pans sideways, as before it never zoomed. */
assert.strictEqual(W.classify(ev({ deltaY: 100, shiftKey: true }), 'auto'), 'pan');

/* The Settings choice to keep the old behaviour zooms everything. */
assert.strictEqual(W.classify(ev({ deltaY: 4 }), 'zoom'), 'zoom');
assert.strictEqual(W.classify(ev({ deltaX: 15 }), 'zoom'), 'zoom');

/* A zero scroll is nothing at all, not a mouse wheel. */
assert.strictEqual(W.looksLikeMouseWheel(ev({})), false);

/* Issue 47: the Ctrl+scroll zoom speed must apply to smooth Linux wheel deltas when Ctrl is really held. */
assert.strictEqual(W.appliesWheelZoomSpeed(ev({ deltaY: 100, ctrlKey: true }), false), true, 'notched wheel with Ctrl');
assert.strictEqual(W.appliesWheelZoomSpeed(ev({ deltaY: 7.3, ctrlKey: true }), true), true, 'smooth fractional delta, Ctrl really held');
assert.strictEqual(W.appliesWheelZoomSpeed(ev({ deltaY: 7.3, ctrlKey: true }), false), false, 'a pinch (no key held) is left alone');
assert.strictEqual(W.appliesWheelZoomSpeed(ev({ deltaY: 100 }), true), false, 'no ctrlKey on the event, no fine zoom');
console.log('  zoom speed applies with a held Ctrl on smooth wheels');
console.log('wheel-utils-test: all passed');
