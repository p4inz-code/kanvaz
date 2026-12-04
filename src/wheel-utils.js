/* wheel-utils.js — tells a mouse wheel from a trackpad scroll (issue: trackpad pan and zoom).

   The canvas used to treat every wheel event as a zoom. On a trackpad a two-finger scroll
   fires the same event, so panning was impossible and every swipe zoomed. A pinch arrives
   with ctrlKey set (Chromium synthesises it), so that still zooms. Pure logic, no DOM, so
   test/wheel-utils-test.js loads this file directly. Dual export at the bottom.

   classify(e, mode) returns 'zoom' or 'pan':
     mode 'zoom'  : everything zooms (the old behaviour, a Settings choice).
     mode 'auto'  : a pinch or a held Ctrl/Cmd zooms. A mouse wheel zooms. A trackpad scroll
                    (small or fractional deltas, or any horizontal movement) pans. */

var KanvazWheelUtils = (function() {

  /* A notched mouse wheel reports whole numbers, usually 100 or 120 a notch (Windows), 3 lines
     (deltaMode 1), or multiples of those. A trackpad reports small and often fractional values. */
  function looksLikeMouseWheel(e) {
    if (e.deltaMode === 1 || e.deltaMode === 2) return true;       /* lines or pages */
    if (e.deltaX !== 0) return false;                              /* a wheel has no sideways travel */
    var dy = Math.abs(e.deltaY);
    if (dy === 0) return false;
    if (dy % 1 !== 0) return false;                                /* fractional: a trackpad */
    return dy >= 50;                                               /* whole and large: a notch */
  }

  function classify(e, mode) {
    if (mode === 'zoom') return 'zoom';
    if (e.ctrlKey || e.metaKey) return 'zoom';                     /* pinch, or Ctrl/Cmd + scroll */
    if (e.shiftKey && e.deltaY !== 0 && e.deltaX === 0 && looksLikeMouseWheel(e)) return 'pan';  /* Shift + wheel pans sideways */
    return looksLikeMouseWheel(e) ? 'zoom' : 'pan';
  }

  return { classify: classify, looksLikeMouseWheel: looksLikeMouseWheel };

})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazWheelUtils;
