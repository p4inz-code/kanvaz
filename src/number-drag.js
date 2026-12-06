/* number-drag.js: every number box can be changed by dragging it (p4inz rule 14).
   One delegated listener covers every input[type=number] that exists now or is made later, in the app and in
   plugin screens. Drag left or right to change the value. Shift moves in steps of ten, Alt in tenths, the arrow keys
   step it, and a click (no drag) lets you type. Nothing here is native: the browser's own spinner is hidden in CSS.
   ES5, var only. */

var KanvazNumberDrag = (function() {
  var THRESHOLD = 3;
  var drag = null;

  function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }

  function decimalsOf(step) {
    var s = String(step), i = s.indexOf('.');
    return i === -1 ? 0 : Math.min(4, s.length - i - 1);
  }

  function clamp(v, input) {
    var lo = num(input.min, -Infinity), hi = num(input.max, Infinity);
    return Math.max(lo, Math.min(hi, v));
  }

  function fire(input, name) {
    var ev;
    if (typeof Event === 'function') ev = new Event(name, { bubbles: true });
    else { ev = document.createEvent('Event'); ev.initEvent(name, true, false); }
    input.dispatchEvent(ev);
  }

  /* Pure helper, so the unit test can call it: the next value for a drag of dx pixels. */
  function valueFor(start, dx, step, mods, min, max) {
    var mult = mods && mods.shift ? 10 : (mods && mods.alt ? 0.1 : 1);
    var v = start + Math.round(dx) * step * mult;
    var dec = decimalsOf(step) + (mods && mods.alt ? 1 : 0);
    v = parseFloat(v.toFixed(dec));
    if (typeof min === 'number' && isFinite(min)) v = Math.max(min, v);
    if (typeof max === 'number' && isFinite(max)) v = Math.min(max, v);
    return v;
  }

  function isNumberBox(t) { return !!(t && t.tagName === 'INPUT' && t.type === 'number' && !t.disabled && !t.readOnly); }

  function onDown(e) {
    if (e.button !== 0 && e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    var t = e.target;
    if (!isNumberBox(t) || document.activeElement === t) return;
    e.preventDefault();
    drag = { input: t, x: e.clientX, start: num(t.value, num(t.min, 0)), moved: false, id: e.pointerId };
    try { if (t.setPointerCapture) t.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
  }

  function onMove(e) {
    if (!drag) return;
    var dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < THRESHOLD) return;
    drag.moved = true;
    document.body.classList.add('kz-number-dragging');
    var t = drag.input;
    var step = num(t.step, 1) || 1;
    var v = valueFor(drag.start, dx, step, { shift: e.shiftKey, alt: e.altKey }, num(t.min, NaN), num(t.max, NaN));
    if (String(v) !== t.value) { t.value = String(v); fire(t, 'input'); }
  }

  function onUp() {
    if (!drag) return;
    var d = drag; drag = null;
    document.body.classList.remove('kz-number-dragging');
    if (d.moved) { fire(d.input, 'change'); return; }
    try { d.input.focus(); d.input.select(); } catch (x) { /* ignore */ }
  }

  function onKey(e) {
    var t = e.target;
    if (!isNumberBox(t)) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    var step = num(t.step, 1) || 1;
    var dir = e.key === 'ArrowUp' ? 1 : -1;
    var v = valueFor(num(t.value, 0), dir, step, { shift: e.shiftKey, alt: e.altKey }, num(t.min, NaN), num(t.max, NaN));
    t.value = String(v);
    fire(t, 'input'); fire(t, 'change');
  }

  function init() {
    if (typeof document === 'undefined') return;
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    document.addEventListener('keydown', onKey, true);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }

  var api = { valueFor: valueFor, clamp: clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
