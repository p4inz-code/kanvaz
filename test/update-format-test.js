#!/usr/bin/env node
/* update-format-test.js: src/update-format.js. Run: node test/update-format-test.js */
var assert = require('assert');
var F = require('../src/update-format');

assert.strictEqual(F.bytes(500), '1 KB');
assert.strictEqual(F.bytes(2048), '2 KB');
assert.strictEqual(F.bytes(5.5 * 1024 * 1024), '5.5 MB');
assert.strictEqual(F.bytes(130 * 1024 * 1024), '130 MB');
assert.strictEqual(F.bytes(-1), '0 KB');
assert.strictEqual(F.bytes('x'), '0 KB');
assert.strictEqual(F.speed(0), '');
assert.strictEqual(F.speed(6.1 * 1024 * 1024), '6.1 MB/s');
assert.strictEqual(F.eta(0, 100), '');
assert.strictEqual(F.eta(100, 0), '');
assert.strictEqual(F.eta(1000, 1000), 'a few seconds left');
assert.strictEqual(F.eta(14 * 1000, 1000), 'about 14 seconds left');
assert.strictEqual(F.eta(90 * 1000, 1000), 'about 2 minutes left');
assert.strictEqual(F.eta(60 * 1000, 1000), 'about 1 minute left');
var MB = 1024 * 1024;
assert.strictEqual(F.line({ transferred: 42 * MB, total: 130 * MB, bytesPerSecond: 6 * MB }), '42 MB of 130 MB, 6.0 MB/s, about 15 seconds left');
assert.strictEqual(F.line({}), '');
assert.strictEqual(F.line({ transferred: 5 * MB, total: 100 * MB }), '5.0 MB of 100 MB');
assert.strictEqual(F.percent({ percent: 42.6 }), 43);
assert.strictEqual(F.percent({ transferred: 25, total: 100 }), 25);
assert.strictEqual(F.percent({ percent: 140 }), 100);
assert.strictEqual(F.percent(null), 0);
console.log('update-format-test: all passed');
