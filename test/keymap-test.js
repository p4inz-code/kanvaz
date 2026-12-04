#!/usr/bin/env node
/* keymap-test.js — src/keymap.js (issue 31, rebindable shortcuts).

   Proves the acceptance points in docs/KEYBINDINGS_PLAN.md that the engine owns:
   default uniqueness, canonical parsing, Caps Lock and Shift-punctuation matching,
   conflict detection, rebind, reset, defensive load, the text-field guard and
   key repeat. Run: node test/keymap-test.js */
var assert = require('assert');
var K = require('../src/keymap');

function ev(key, mods) {
  mods = mods || {};
  return { key: key, ctrlKey: !!mods.ctrl, metaKey: !!mods.meta, altKey: !!mods.alt, shiftKey: !!mods.shift, repeat: !!mods.repeat };
}

function testParseAndFormat() {
  assert.strictEqual(K.canonical('ctrl+s'), null, 'modifiers are case-sensitive words');
  assert.strictEqual(K.canonical('Ctrl+s'), 'Ctrl+S');
  assert.strictEqual(K.canonical('Shift+Ctrl+S'), 'Ctrl+Shift+S', 'modifier order is Ctrl, Alt, Shift');
  assert.strictEqual(K.canonical('Alt+Ctrl+Shift+K'), 'Ctrl+Alt+Shift+K');
  assert.strictEqual(K.canonical('Delete'), 'Delete');
  assert.strictEqual(K.canonical('Shift+ArrowLeft'), 'Shift+ArrowLeft');
  assert.strictEqual(K.canonical('+'), '=', '+ and = are one key');
  assert.strictEqual(K.canonical('_'), '-', '- and _ are one key');
  assert.strictEqual(K.canonical('Shift+?'), '?', 'a symbol never demands Shift');
  assert.strictEqual(K.canonical('Ctrl+Space'), 'Ctrl+Space');
  var bad = [null, undefined, '', 42, {}, 'Ctrl+', 'Ctrl+Shift', 'Hyper+S', 'Ctrl+Nope', 'Control', 'Shift'];
  for (var i = 0; i < bad.length; i++) assert.strictEqual(K.canonical(bad[i]), null, 'rejects ' + String(bad[i]));
}

function testMatching() {
  /* Caps Lock: the browser reports an uppercase key with Shift off. */
  assert(K.matches(ev('S', { ctrl: true }), 'Ctrl+S'), 'Ctrl+S under Caps Lock');
  assert(K.matches(ev('s', { ctrl: true }), 'Ctrl+S'));
  assert(!K.matches(ev('s', { ctrl: true, shift: true }), 'Ctrl+S'), 'Shift is not ignored for letters');
  assert(K.matches(ev('S', { ctrl: true, shift: true }), 'Ctrl+Shift+S'));
  assert(K.matches(ev('s', { meta: true }), 'Ctrl+S'), 'Cmd counts as Ctrl');
  assert(!K.matches(ev('s', { ctrl: true, alt: true }), 'Ctrl+S'), 'extra Alt blocks the match');
  assert(!K.matches(ev('s'), 'Ctrl+S'));
  /* Shift punctuation: ? needs Shift on most layouts; + needs it on a US layout. */
  assert(K.matches(ev('?', { shift: true }), '?'));
  assert(K.matches(ev('?'), '?'));
  assert(K.matches(ev('+', { shift: true }), '='), '+ matches the = binding');
  assert(K.matches(ev('=', {}), '='));
  assert(K.matches(ev('_', { shift: true }), '-'));
  assert(K.matches(ev(' ', {}), 'Space'));
  assert(K.matches(ev('ArrowLeft', { shift: true }), 'Shift+ArrowLeft'));
  assert(!K.matches(ev('ArrowLeft', {}), 'Shift+ArrowLeft'));
}

function testFromEvent() {
  assert.strictEqual(K.fromEvent(ev('s', { ctrl: true, shift: true })), 'Ctrl+Shift+S');
  assert.strictEqual(K.fromEvent(ev('S', { ctrl: true })), 'Ctrl+S', 'Caps Lock does not leak into the binding');
  assert.strictEqual(K.fromEvent(ev('Shift', { shift: true })), null, 'modifier alone is ignored');
  assert.strictEqual(K.fromEvent(ev('Control', { ctrl: true })), null);
  assert.strictEqual(K.fromEvent(ev('F1')), 'F1');
  assert.strictEqual(K.fromEvent(ev('?', { shift: true })), '?');
  assert.strictEqual(K.fromEvent(ev('+', { shift: true })), '=');
  assert.strictEqual(K.fromEvent(ev(' ')), 'Space');
  assert.strictEqual(K.fromEvent(ev('Dead')), null, 'unknown named key does not make a dead binding');
  assert.strictEqual(K.fromEvent(null), null);
}

function testRegistry() {
  var acts = K.actions();
  assert(acts.length > 60, 'registry has the Board View actions: ' + acts.length);
  var ids = {};
  acts.forEach(function(a) {
    assert(!ids[a.id], 'duplicate action id ' + a.id); ids[a.id] = 1;
    assert(a.def, a.id + ' has a valid default');
    assert(K.SCOPES.indexOf(a.scope) !== -1, a.id + ' has a known scope');
    assert(a.label && a.group, a.id + ' has a label and a group');
  });
  assert.deepStrictEqual(K.defaultConflicts(), [], 'defaults must be unique within overlapping scopes');
  /* Every action the current dispatcher handles is present. */
  ['core.saveBoard', 'core.saveBoardAs', 'core.openBoard', 'core.search', 'core.commandPalette', 'core.homeScreen',
   'core.undo', 'core.redo', 'core.selectAll', 'core.group', 'core.ungroup', 'core.layers', 'core.toggleTheme',
   'core.help', 'core.settings', 'core.sidePanel', 'core.prevSection', 'core.nextSection', 'core.about',
   'core.isolate', 'core.mapView', 'core.moodLock', 'core.topMode', 'core.zoomReset', 'core.zoomIn', 'core.zoomOut',
   'core.zoomFit', 'core.zoomToSelection', 'core.escape', 'core.deleteSelected', 'core.duplicateSelected',
   'core.togglePin', 'core.annotate', 'core.toggleAnnotations', 'core.connections', 'core.properties',
   'core.nudgeLeft', 'core.nudgeFarLeft', 'core.nudgeRight', 'core.nudgeFarRight', 'core.nudgeUp',
   'core.nudgeFarUp', 'core.nudgeDown', 'core.nudgeFarDown', 'core.bookmarkRecall1', 'core.bookmarkSave9'
  ].forEach(function(id) { assert(K.getAction(id), 'missing ' + id); });
  /* A deliberately broken registry is caught. */
  var broken = [
    { id: 'a', scope: 'global', def: 'Ctrl+X', aliases: [] },
    { id: 'b', scope: 'card', def: 'Ctrl+X', aliases: [] }
  ];
  assert.strictEqual(K.defaultConflicts(broken).length, 1);
  /* Disjoint scopes may share a key (F fits in Board and Map). */
  var disjoint = [
    { id: 'a', scope: 'map', def: 'F', aliases: [] },
    { id: 'b', scope: 'board', def: 'F', aliases: [] }
  ];
  assert.strictEqual(K.defaultConflicts(disjoint).length, 0);
}

function testRebindAndReset() {
  var km = K.create();
  assert.strictEqual(km.binding('core.saveBoard'), 'Ctrl+S');
  var r = km.setBinding('core.saveBoard', 'Ctrl+Alt+S');
  assert(r.ok && r.binding === 'Ctrl+Alt+S');
  assert.strictEqual(km.binding('core.saveBoard'), 'Ctrl+Alt+S');
  assert.strictEqual(km.isDefault('core.saveBoard'), false);
  assert.deepStrictEqual(km.overrides(), { 'core.saveBoard': 'Ctrl+Alt+S' });
  assert.strictEqual(km.resolve(ev('s', { ctrl: true, alt: true }), {}), 'core.saveBoard');
  assert.strictEqual(km.resolve(ev('s', { ctrl: true }), {}), null, 'the old key no longer saves');
  /* Setting a binding back to its default stores nothing. */
  km.setBinding('core.saveBoard', 'Ctrl+S');
  assert.deepStrictEqual(km.overrides(), {});
  /* Refuses a same-scope conflict and names the other action. */
  var c = km.setBinding('core.saveBoard', 'Ctrl+O');
  assert(!c.ok && /Open board/.test(c.error) && c.conflict === 'core.openBoard');
  assert.strictEqual(km.binding('core.saveBoard'), 'Ctrl+S', 'a refused change changes nothing');
  /* A binding held by an alias also conflicts. */
  assert(!km.setBinding('core.undo', 'Ctrl+Shift+Z').ok, 'Ctrl+Shift+Z belongs to Redo');
  /* Invalid text is refused. */
  assert(!km.setBinding('core.saveBoard', 'nonsense').ok);
  assert(!km.setBinding('core.nope', 'Ctrl+S').ok);
  /* Reset one row, then all. */
  km.setBinding('core.togglePin', 'Ctrl+P');
  km.setBinding('core.annotate', 'Ctrl+Shift+A');
  km.reset('core.togglePin');
  assert.strictEqual(km.binding('core.togglePin'), 'P');
  km.resetAll();
  assert.deepStrictEqual(km.overrides(), {});
  assert.strictEqual(km.binding('core.annotate'), 'A');
  /* Swapping two actions needs a free step: A to a spare key, B to A, A to B. */
  km.setBinding('core.togglePin', 'Q');
  assert(km.setBinding('core.annotate', 'P').ok);
  assert(km.setBinding('core.togglePin', 'A').ok);
}

function testLoadIsDefensive() {
  var km = K.create({
    'core.saveBoard': 'Ctrl+Alt+S',     /* fine */
    'core.nope': 'Ctrl+Q',              /* unknown action */
    'core.openBoard': 'garbage',        /* malformed */
    'core.search': 42,                  /* wrong type */
    'core.undo': 'Ctrl+Alt+S',          /* collides with the first override */
    'core.help': 'F1'
  });
  assert.deepStrictEqual(km.overrides(), { 'core.saveBoard': 'Ctrl+Alt+S', 'core.help': 'F1' });
  assert.strictEqual(km.binding('core.undo'), 'Ctrl+Z', 'a colliding override falls back to the default');
  assert.strictEqual(K.create(null).binding('core.saveBoard'), 'Ctrl+S');
  assert.strictEqual(K.create('x').binding('core.saveBoard'), 'Ctrl+S');
  assert.strictEqual(K.create(['a']).binding('core.saveBoard'), 'Ctrl+S');
}

function testResolveAndGuards() {
  var km = K.create();
  var board = { hasSelection: true };
  assert.strictEqual(km.resolve(ev('s', { ctrl: true }), board), 'core.saveBoard');
  assert.strictEqual(km.resolve(ev('S', { ctrl: true }), board), 'core.saveBoard', 'Caps Lock Ctrl+S saves, it does not open Settings');
  assert.strictEqual(km.resolve(ev('s', {}), board), 'core.settings');
  assert.strictEqual(km.resolve(ev('a', { ctrl: true }), board), 'core.selectAll', 'Ctrl+A is not Annotate');
  assert.strictEqual(km.resolve(ev('a', {}), board), 'core.annotate');
  assert.strictEqual(km.resolve(ev('?', { shift: true }), board), 'core.help');
  assert.strictEqual(km.resolve(ev('Backspace', {}), board), 'core.deleteSelected', 'Backspace is Delete');
  assert.strictEqual(km.resolve(ev('Z', { ctrl: true, shift: true }), board), 'core.redo');
  assert.strictEqual(km.resolve(ev('y', { ctrl: true }), board), 'core.redo');
  assert.strictEqual(km.resolve(ev('+', { shift: true }), board), 'core.zoomIn');
  assert.strictEqual(km.resolve(ev('l', { shift: true }), board), 'core.layers');
  assert.strictEqual(km.resolve(ev('L', {}), board), 'core.toggleTheme');
  assert.strictEqual(km.resolve(ev('l', { ctrl: true, shift: true }), board), 'core.moodLock');
  assert.strictEqual(km.resolve(ev('3', {}), board), 'core.bookmarkRecall3');
  assert.strictEqual(km.resolve(ev('3', { ctrl: true }), board), 'core.bookmarkSave3');
  /* Card actions need a selection. */
  assert.strictEqual(km.resolve(ev('p', {}), { hasSelection: false }), null);
  assert.strictEqual(km.resolve(ev('Delete', {}), { hasSelection: false }), null);
  /* The text-field guard wins over every bare-key action, including after a rebind. */
  var typing = { inText: true, hasSelection: true };
  assert.strictEqual(km.resolve(ev('p', {}), typing), null);
  assert.strictEqual(km.resolve(ev('a', { ctrl: true }), typing), null, 'Ctrl+A stays native inside a text field');
  assert.strictEqual(km.resolve(ev('z', { ctrl: true }), typing), null);
  assert.strictEqual(km.resolve(ev('s', { ctrl: true }), typing), 'core.saveBoard', 'always-scope keys still fire while typing');
  km.setBinding('core.togglePin', 'X');
  assert.strictEqual(km.resolve(ev('x', {}), typing), null, 'a rebound bare key still never types into a note');
  /* Key repeat: only nudge repeats. */
  assert.strictEqual(km.resolve(ev('s', { ctrl: true, repeat: true }), board), null);
  assert.strictEqual(km.resolve(ev('ArrowLeft', { repeat: true }), board), 'core.nudgeLeft');
  assert.strictEqual(km.resolve(ev('ArrowLeft', { shift: true, repeat: true }), board), 'core.nudgeFarLeft');
  /* Map View only sees global actions; Presentation and MoodLock only their own. */
  assert.strictEqual(km.resolve(ev('m', {}), { map: true }), 'core.mapView');
  assert.strictEqual(km.resolve(ev('0', {}), { map: true }), 'map.resetView', '0 is the Map View reset, not the board zoom');
  assert.strictEqual(km.resolve(ev('=', {}), { map: true }), null, 'board zoom keys are Board View only');
  assert.strictEqual(km.resolve(ev('s', { ctrl: true }), { presentation: true }), 'core.saveBoard', 'always keys are the dispatcher\'s call');
  assert.strictEqual(km.resolve(ev('m', {}), { presentation: true }), null);
  assert.strictEqual(km.resolve(ev('p', {}), { moodlock: true, hasSelection: true }), null);
  assert.strictEqual(km.resolve(ev('3', {}), { scratch: true }), 'scratch.tool3', 'Scratch owns the number keys');
}

function testLabels() {
  var km = K.create();
  assert.strictEqual(km.label('core.saveBoard'), 'Ctrl+S');
  assert.strictEqual(km.label('core.saveBoard', true), 'Cmd+S');
  km.setBinding('core.saveBoard', 'Ctrl+Alt+S');
  assert.strictEqual(km.label('core.saveBoard'), 'Ctrl+Alt+S', 'labels read the live binding');
  assert.strictEqual(km.label('core.nope'), '');
}

testParseAndFormat();
testMatching();
testFromEvent();
testRegistry();
testRebindAndReset();
testLoadIsDefensive();
testResolveAndGuards();
testLabels();
console.log('keymap-test: all passed');
