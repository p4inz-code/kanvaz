#!/usr/bin/env node
/* paste-guard-test.js — src/paste-guard.js (issue 40, middle-click paste on Linux).
   Run: node test/paste-guard-test.js */
var assert = require('assert');
var G = require('../src/paste-guard');

function clock() {
  var t = 1000;
  var f = function() { return t; };
  f.advance = function(ms) { t += ms; };
  return f;
}

function testMiddleClickPasteIsIgnored() {
  var now = clock(), g = G.create(now);
  assert.strictEqual(g.shouldIgnorePaste(), false, 'nothing happened yet, so a paste is a real paste');
  g.noteMiddleRelease();
  now.advance(5);
  assert.strictEqual(g.shouldIgnorePaste(), true, 'a paste right after a middle release is the selection clipboard');
  now.advance(G.WINDOW_MS - 10);
  assert.strictEqual(g.shouldIgnorePaste(), true, 'still inside the window');
  now.advance(20);
  assert.strictEqual(g.shouldIgnorePaste(), false, 'a paste long after a middle release is a real paste');
}

function testARealPasteKeyAlwaysWins() {
  var now = clock(), g = G.create(now);
  g.noteMiddleRelease();
  now.advance(100);
  g.notePasteKey();
  now.advance(50);
  assert.strictEqual(g.shouldIgnorePaste(), false, 'Ctrl+V after a pan is a real paste');
  /* A paste key BEFORE the middle release does not excuse the later paste. */
  var now2 = clock(), g2 = G.create(now2);
  g2.notePasteKey();
  now2.advance(100);
  g2.noteMiddleRelease();
  now2.advance(10);
  assert.strictEqual(g2.shouldIgnorePaste(), true, 'an older paste key does not excuse a paste after a middle release');
}

function testEachGuardIsIndependent() {
  var a = G.create(clock()), b = G.create(clock());
  a.noteMiddleRelease();
  assert.strictEqual(b.shouldIgnorePaste(), false);
}

function testPasteKeys() {
  var key = function(k, o) { var e = { key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }; for (var p in o) e[p] = o[p]; return e; };
  assert(G.isPasteKey(key('v', { ctrlKey: true })));
  assert(G.isPasteKey(key('V', { ctrlKey: true })), 'Caps Lock');
  assert(G.isPasteKey(key('v', { metaKey: true })), 'Cmd+V');
  assert(G.isPasteKey(key('Insert', { shiftKey: true })));
  assert(!G.isPasteKey(key('v', {})), 'a plain v is typing');
  assert(!G.isPasteKey(key('v', { ctrlKey: true, altKey: true })));
  assert(!G.isPasteKey(key('c', { ctrlKey: true })));
  assert(!G.isPasteKey(key('Insert', {})));
  assert(!G.isPasteKey(null));
}

function testDefaultClockWorks() {
  var g = G.create();
  g.noteMiddleRelease();
  assert.strictEqual(g.shouldIgnorePaste(), true, 'the real clock is used when none is given');
}

testMiddleClickPasteIsIgnored();
testARealPasteKeyAlwaysWins();
testEachGuardIsIndependent();
testPasteKeys();
testDefaultClockWorks();
console.log('paste-guard-test: all passed');
