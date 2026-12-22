var B = require('../src/mouse-binding.js'), assert = require('assert'), n = 0;
function t(name, f) { f(); n++; }
function ev(o) { return Object.assign({ button: 0, altKey: false, ctrlKey: false, shiftKey: false, metaKey: false }, o || {}); }

t('old saved values still mean modifier plus left button', function() {
  ['alt', 'ctrl', 'shift', 'ctrl+alt', 'ctrl+shift', 'alt+shift'].forEach(function(s) {
    var p = B.parse(s); assert(p && p.button === 0 && p.keys.length === 0, s);
    assert.strictEqual(B.canonical(s), s.split('+').sort(function(a, b) { return ['ctrl', 'alt', 'shift'].indexOf(a) - ['ctrl', 'alt', 'shift'].indexOf(b); }).join('+'));
  });
  assert(B.parse('off').off);
  assert.strictEqual(B.canonical('alt+ctrl'), 'ctrl+alt');
});
t('buttons and held keys parse and come back', function() {
  assert.strictEqual(B.canonical('shift+middle'), 'shift+middle');
  assert.strictEqual(B.canonical('right+alt'), 'alt+right');
  assert.strictEqual(B.canonical('k:KeyQ'), 'k:KeyQ');
  assert.strictEqual(B.canonical('k:Space+alt+back'), 'k:Space+alt+back');
  assert.strictEqual(B.canonical('left'), 'left');
});
t('bad text is refused', function() {
  ['', 'banana', 'alt+alt', 'left+right', 'k:', 'k:a b', 'k:KeyA+k:KeyB+k:KeyC', 'ctrl+k:KeyA+k:KeyA', null, 5].forEach(function(s) { assert.strictEqual(B.parse(s), null, String(s)); assert.strictEqual(B.canonical(s), ''); });
});
t('matching is exact on modifiers, button and held keys', function() {
  assert(B.matches('alt', ev({ altKey: true })));
  assert(!B.matches('alt', ev({ altKey: true, ctrlKey: true })), 'Ctrl+Alt is not Alt');
  assert(!B.matches('alt', ev({ altKey: true, button: 1 })), 'middle is not left');
  assert(B.matches('ctrl', ev({ metaKey: true })), 'Cmd counts as Ctrl');
  assert(B.matches('shift+middle', ev({ shiftKey: true, button: 1 })));
  assert(!B.matches('off', ev()));
  assert(B.matches('k:KeyQ', ev(), { KeyQ: true }));
  assert(!B.matches('k:KeyQ', ev(), {}));
  assert(!B.matches('k:KeyQ', ev()));
  assert(B.matches('k:KeyQ+alt+right', ev({ altKey: true, button: 2 }), { KeyQ: true }));
  assert(B.matches('left', ev()), 'a bare left press');
});
t('words a person reads', function() {
  assert.strictEqual(B.describe('alt'), 'Alt + Left');
  assert.strictEqual(B.describe('ctrl+shift+middle'), 'Ctrl + Shift + Middle');
  assert.strictEqual(B.describe('k:KeyQ'), 'Q + Left');
  assert.strictEqual(B.describe('k:Space+right'), 'Space + Right');
  assert.strictEqual(B.describe('off'), 'Off');
  assert.strictEqual(B.describe('nonsense'), '');
});
t('capture from a mouse press and from a key press', function() {
  assert.strictEqual(B.fromMouseEvent(ev({ altKey: true, button: 2 })), 'alt+right');
  assert.strictEqual(B.fromMouseEvent(ev({ ctrlKey: true, shiftKey: true, button: 1 })), 'ctrl+shift+middle');
  assert.strictEqual(B.fromMouseEvent(ev({ button: 0 }), { KeyV: true, ControlLeft: true }), 'k:KeyV');
  assert.strictEqual(B.fromMouseEvent(ev({ button: 7 })), null);
  assert.strictEqual(B.fromKeyEvent({ code: 'KeyQ' }), 'k:KeyQ');
  assert.strictEqual(B.fromKeyEvent({ code: 'KeyQ', altKey: true }), 'k:KeyQ+alt');
  assert.strictEqual(B.fromKeyEvent({ code: 'ShiftLeft', shiftKey: true }), null, 'a modifier alone is not a binding');
});
t('clashes name the other actions that would fire on the same press', function() {
  var o = { pan: 'alt', zoom: 'ctrl', select: 'ctrl' };
  assert.deepStrictEqual(B.clashes('ctrl', o, 'zoom'), ['select']);
  assert.deepStrictEqual(B.clashes('alt+ctrl', o, 'pan'), []);
  assert.deepStrictEqual(B.clashes('off', o, 'pan'), []);
  assert.deepStrictEqual(B.clashes('ctrl+left', o, 'zoom'), ['select'], 'left is the same as saying nothing');
});
console.log('mouse-binding-test: all passed (' + n + ')');
