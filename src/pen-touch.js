/* pen-touch.js (9.9.2) — pen tablet and touch screen support.
   Touch on the board: two fingers move and pinch the view, a two-finger tap undoes, a three-finger tap redoes, and
   pressing and holding opens the right-click menu. Pen: pressure sets the thickness of a pen or highlighter stroke
   (curve: soft, even or firm), the side button can right-click, pan or erase, and the eraser end erases strokes.
   Every part has a switch in Settings, Pen and touch, and Pen tablet mode turns the whole set on at once. */

var KanvazPenTouch = (function() {

  var HOLD_MS = { short: 350, normal: 550, long: 800 };
  var CURVES = { soft: 0.6, even: 1, firm: 1.7 };
  var pointers = {};       /* active touch pointers: id -> {x, y, x0, y0, t0} */
  var gesture = null;      /* two-finger pan and pinch in progress */
  var tapInfo = null;      /* a possible multi-finger tap: {count, t0, moved} */
  var holdTimer = null;

  function S() { return (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : {}; }
  function count() { var n = 0; for (var k in pointers) if (Object.prototype.hasOwnProperty.call(pointers, k)) n++; return n; }
  function pts() { var a = []; for (var k in pointers) if (Object.prototype.hasOwnProperty.call(pointers, k)) a.push(pointers[k]); return a; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  /* Thickness factor for a pen stroke from the average pressure (0 to 1). Mouse and touch have no pressure: 1. */
  function pressureFactor(avgPressure) {
    var s = S();
    if (!s.penPressure || !isFinite(avgPressure) || avgPressure <= 0) return 1;
    var curve = CURVES[s.pressureCurve] || 1;
    var p = Math.pow(Math.max(0.02, Math.min(1, avgPressure)), 1 / curve);
    return Math.round((0.35 + 1.3 * p) * 100) / 100;      /* 0.35 times a light touch up to 1.65 times a firm one */
  }

  /* What a pen event means: 'erase' for the eraser end, or the side button's chosen job. */
  function penRole(e) {
    if (!e || e.pointerType !== 'pen') return null;
    var s = S();
    var eraserEnd = e.button === 5 || (e.buttons & 32) === 32;
    if (eraserEnd && s.eraserEnd !== false) return 'erase';
    var side = e.button === 2 || (e.buttons & 2) === 2;
    if (side) { var a = s.penSideButton || 'rightclick'; return a === 'eraser' ? 'erase' : (a === 'pan' ? 'pan' : 'rightclick'); }
    return null;
  }

  function cancelHold() { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } }

  function onDown(e) {
    if (e.pointerType !== 'touch') return;
    var s = S();
    if (!s.touchGestures) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: Date.now() };
    var n = count();
    if (n === 1) {
      tapInfo = { count: 1, t0: Date.now(), moved: false };
      cancelHold();
      var target = e.target, x = e.clientX, y = e.clientY, ms = HOLD_MS[s.longPressMenu] || HOLD_MS.normal;
      holdTimer = setTimeout(function() {
        holdTimer = null;
        var p = pointers[e.pointerId];
        if (!p || Math.hypot(p.x - p.x0, p.y - p.y0) > 8) return;
        target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }));
        if (tapInfo) tapInfo.moved = true;
      }, ms);
    } else {
      cancelHold();
      if (tapInfo) tapInfo.count = Math.max(tapInfo.count, n);
      if (n === 2) {
        var a = pts(), cx = (a[0].x + a[1].x) / 2, cy = (a[0].y + a[1].y) / 2;
        gesture = { d0: dist(a[0], a[1]) || 1, cx: cx, cy: cy, scale0: (typeof KanvazCanvas !== 'undefined' ? KanvazCanvas.getScale() : 1), last: { cx: cx, cy: cy } };
      }
    }
  }

  function onMove(e) {
    var p = pointers[e.pointerId];
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(p.x - p.x0, p.y - p.y0) > 10) { if (tapInfo) tapInfo.moved = true; cancelHold(); }
    if (count() === 2 && gesture && typeof KanvazCanvas !== 'undefined') {
      var a = pts(), cx = (a[0].x + a[1].x) / 2, cy = (a[0].y + a[1].y) / 2, d = dist(a[0], a[1]) || 1, s = S();
      var box = document.getElementById('canvas-container'), r = box ? box.getBoundingClientRect() : { left: 0, top: 0 };
      KanvazCanvas.panBy(cx - gesture.last.cx, cy - gesture.last.cy);
      if (s.pinchZoom !== false) KanvazCanvas.setZoom(gesture.scale0 * d / gesture.d0, cx - r.left, cy - r.top);
      gesture.last = { cx: cx, cy: cy };
      e.preventDefault();
    }
  }

  function onUp(e) {
    var p = pointers[e.pointerId];
    if (!p) return;
    var wasCount = count();
    delete pointers[e.pointerId];
    cancelHold();
    if (count() === 0) {
      /* A quick tap with two or three fingers that did not move. */
      if (tapInfo && !tapInfo.moved && tapInfo.count >= 2 && Date.now() - tapInfo.t0 < 320) {
        var s = S();
        if (s.twoFingerTapUndo !== false && typeof KanvazCommands !== 'undefined') {
          KanvazCommands.runCommand(tapInfo.count >= 3 ? 'core.redo' : 'core.undo', {});
          if (typeof KanvazUI !== 'undefined' && KanvazUI.toast) KanvazUI.toast(tapInfo.count >= 3 ? 'Redo' : 'Undo');
        }
      }
      tapInfo = null; gesture = null;
    } else if (count() < 2) { gesture = null; }
    void wasCount;
  }

  /* Suggest Pen tablet mode when a pen (or a coarse touch screen) is in use and the mode is off. Custom island,
     one suggestion per session, "Don't ask again" is remembered in Settings, Pen and touch. */
  var suggested = false, touchCount = 0;
  function suggestState() {
    var s = (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : null;
    return s ? { on: !!s.penTabletMode, ask: s.penSuggest !== false } : null;
  }
  function suggestMode() {
    var st = suggestState();
    if (suggested || !st || st.on || !st.ask || document.getElementById('pen-suggest')) return;
    suggested = true;
    var box = document.createElement('div'); box.id = 'pen-suggest'; box.className = 'pen-suggest'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Pen tablet mode');
    var tx = document.createElement('div'); tx.className = 'ps-text';
    tx.textContent = 'Using a pen or touch? Pen tablet mode gives you bigger controls, touch gestures and pen pressure.';
    var row = document.createElement('div'); row.className = 'ps-row';
    function btn(label, cls, fn) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (cls ? ' ' + cls : ''); b.textContent = label; b.onclick = function() { close(); fn(); }; row.appendChild(b); return b; }
    function close() { if (box.parentNode) box.parentNode.removeChild(box); }
    var yes = btn('Turn it on', 'primary', function() { applyMode(true); });
    btn('Not now', '', function() {});
    btn("Don't ask again", '', function() { KanvazUI_Extended.updateSettings({ penSuggest: false }); });
    box.appendChild(tx); box.appendChild(row); document.body.appendChild(box);
    box.addEventListener('keydown', function(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    setTimeout(function() { try { yes.focus(); } catch (e) { /* ignore */ } }, 0);
  }
  function noteInput(e) {
    if (e.pointerType === 'pen') suggestMode();
    else if (e.pointerType === 'touch') { touchCount++; if (touchCount >= 6) suggestMode(); }
  }

  function init() {
    var box = document.getElementById('canvas-container');
    if (!box) return;
    box.addEventListener('pointerdown', noteInput, true);
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.whenSettingsLoaded) {
        KanvazUI_Extended.whenSettingsLoaded().then(function() { setTimeout(suggestMode, 2500); });
      }
    } catch (e) { /* ignore */ }
    box.addEventListener('pointerdown', onDown, true);
    box.addEventListener('pointermove', onMove, true);
    box.addEventListener('pointerup', onUp, true);
    box.addEventListener('pointercancel', onUp, true);
  }

  /* Pen tablet mode: one switch that sets the whole group. Turning it off puts back what it changed. */
  /* The settings Pen tablet mode changes, and what each is on a new install. */
  var MODE_KEYS = { density: 'comfortable', touchGestures: true, pinchZoom: true, twoFingerTapUndo: true, penPressure: true, eraserEnd: true };
  var MODE_ON = { penTabletMode: true, density: 'large', touchGestures: true, pinchZoom: true, twoFingerTapUndo: true, penPressure: true, eraserEnd: true };

  function applyMode(on) {
    if (typeof KanvazUI_Extended === 'undefined') return;
    var s = KanvazUI_Extended.getSettings() || {}, patch = {}, k;
    if (on) {
      for (k in MODE_ON) patch[k] = MODE_ON[k];
      /* Remember what these were, so turning the mode off can put them back. Turning it on twice keeps the first memory. */
      if (!s.penTabletMode) {
        var before = {};
        for (k in MODE_KEYS) before[k] = s[k] === undefined ? MODE_KEYS[k] : s[k];
        patch.penTabletPrev = before;
      }
    } else {
      var prev = s.penTabletPrev && typeof s.penTabletPrev === 'object' ? s.penTabletPrev : MODE_KEYS;
      for (k in MODE_KEYS) {
        /* Put a value back only if it is still the one the mode set. A change the person made while the mode was on stays. */
        if (s[k] === MODE_ON[k]) patch[k] = prev[k] === undefined ? MODE_KEYS[k] : prev[k];
      }
      patch.penTabletMode = false;
      patch.penTabletPrev = null;
    }
    KanvazUI_Extended.updateSettings(patch);
  }

  var api = { suggestMode: suggestMode, init: init, pressureFactor: pressureFactor, penRole: penRole, applyMode: applyMode, CURVES: CURVES, HOLD_MS: HOLD_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
