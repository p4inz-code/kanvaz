/* The radial menu's geometry and saved-wheel cleaning, without a screen. Run by npm run validate. */
var assert = require('assert');
var R = require('../src/radial-menu.js');
/* slot under the pointer: slot 0 is straight up, then clockwise every 45 degrees */
var hub = 46, up = [0, -100], ur = [70, -70], rt = [100, 0], dn = [0, 100], lf = [-100, 0], ul = [-70, -70];
assert.strictEqual(R.slotAtPoint(up[0], up[1], hub, 8), 0, 'up is slot 1');
assert.strictEqual(R.slotAtPoint(ur[0], ur[1], hub, 8), 1, 'up right is slot 2');
assert.strictEqual(R.slotAtPoint(rt[0], rt[1], hub, 8), 2, 'right is slot 3');
assert.strictEqual(R.slotAtPoint(dn[0], dn[1], hub, 8), 4, 'down is slot 5');
assert.strictEqual(R.slotAtPoint(lf[0], lf[1], hub, 8), 6, 'left is slot 7');
assert.strictEqual(R.slotAtPoint(ul[0], ul[1], hub, 8), 7, 'up left is slot 8');
assert.strictEqual(R.slotAtPoint(10, 10, hub, 8), -1, 'inside the hub is no slot');
assert.strictEqual(R.slotAtPoint(0, -hub, hub, 8), 0, 'the edge of the hub counts as a slot');
for (var deg = 0; deg < 360; deg += 1) {      /* every angle lands in exactly one slot, in order */
  var a = deg * Math.PI / 180, k = R.slotAtPoint(Math.sin(a) * 90, -Math.cos(a) * 90, hub, 8);
  assert.ok(k >= 0 && k < 8, 'angle ' + deg + ' gives a slot');
  assert.strictEqual(k, Math.floor(((deg + 22.5) % 360) / 45), 'angle ' + deg + ' is slot ' + k);
}
assert.strictEqual(R.slotAngle(0, 8), -90); assert.strictEqual(R.slotAngle(2, 8), 0);
/* the wheel stays on screen */
var c = R.clampCenter(5, 5, 150, 1280, 720, 0); assert.deepStrictEqual(c, { x: 150, y: 150 }, 'top left corner is pulled in');
c = R.clampCenter(1275, 715, 150, 1280, 720, 0); assert.deepStrictEqual(c, { x: 1130, y: 570 }, 'bottom right corner is pulled in');
c = R.clampCenter(640, 360, 150, 1280, 720, 0); assert.deepStrictEqual(c, { x: 640, y: 360 }, 'the middle is untouched');
c = R.clampCenter(640, 715, 150, 1280, 720, 44); assert.strictEqual(c.y, 526, 'room is kept for the tabs under the card centre');
c = R.clampCenter(640, 360, 700, 1280, 720, 0); assert.ok(isFinite(c.x) && isFinite(c.y), 'a window smaller than the wheel does not break');
assert.strictEqual(R.ringOfDistance(30, 44, null, [108, 158]), -1); assert.strictEqual(R.ringOfDistance(80, 44, null, [108, 158]), 0); assert.strictEqual(R.ringOfDistance(120, 44, null, [108, 158]), 1);
/* which wheel set a card gets */
assert.strictEqual(R.typeGroup(null, false), 'Board'); assert.strictEqual(R.typeGroup('image', false), 'Picture'); assert.strictEqual(R.typeGroup('gif', false), 'Picture');
assert.strictEqual(R.typeGroup('note', false), 'Note'); assert.strictEqual(R.typeGroup('text', true), 'Frame'); assert.strictEqual(R.typeGroup('model3d', false), 'Other');
/* defaults: every wheel has eight slots, every command exists, and no wheel repeats one */
var ids = {}; R.LIB.forEach(function(c) { assert.ok(!ids[c.id], 'unique command ' + c.id); ids[c.id] = 1; assert.ok(c.label && c.icon && typeof c.run === 'function', c.id + ' is complete'); });
R.TYPES.forEach(function(t) { R.WHEELS.forEach(function(w) {
  var l = R.DEFAULT_WHEELS[t][w]; assert.strictEqual(l.length, 8, t + ' ' + w + ' has 8 slots');
  l.forEach(function(id) { assert.ok(ids[id], t + ' ' + w + ' uses a real command: ' + id); });
  assert.strictEqual(new Set(l).size, 8, t + ' ' + w + ' has no repeats');
}); });
/* saved wheels are cleaned: unknown commands and short lists */
global.KanvazUI_Extended = { getSettings: function() { return { radialWheels: { Picture: { Actions: ['duplicate', 'nope', 'crop'] } }, radialOpeners: { Actions: 'Middle', Arrange: 'Bogus' } }; } };
var w = R.wheels();
assert.deepStrictEqual(w.Picture.Actions, ['duplicate', null, 'crop', null, null, null, null, null], 'unknown ids empty, list padded to 8');
assert.strictEqual(w.Note.Actions.length, 8, 'other wheels keep their defaults');
var o = R.openers(); assert.strictEqual(o.Actions, 'Middle'); assert.strictEqual(o.Arrange, 'Off', 'a bad opener falls back to the default'); assert.strictEqual(o.Style, 'Off');
global.KanvazUI_Extended = { getSettings: function() { return { radialWheels: '<script>', radialOpeners: 5 }; } };
assert.doesNotThrow(function() { R.wheels(); R.openers(); }, 'garbage settings cannot break it');
console.log('radial-test: all passed');
