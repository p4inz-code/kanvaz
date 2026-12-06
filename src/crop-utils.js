/* crop-utils.js — pure geometry for the non-destructive crop tool (issue 26).

   A crop is stored on the card as fractions of the picture's NATURAL size:
     card.crop = { x, y, w, h }   (all 0-1; null or missing = no crop)
   The picture itself is never changed. Rendering uses CSS object-view-box,
   export draws only the source rectangle, and Reset crop removes the field.

   Everything here is a pure function, so test/crop-test.js can load this file
   directly. Dual export at the bottom, same pattern as cards-color-utils.js. */

var KanvazCropUtils = (function() {

  var EPS = 1e-6;
  /* Smallest crop edge, as a fraction of the picture. Stops a box from
     collapsing to nothing while a handle is dragged. */
  var MIN_FRACTION = 0.02;

  function isNum(n) { return typeof n === 'number' && isFinite(n); }

  function round6(n) { return Math.round(n * 1e6) / 1e6; }

  /* A crop is either valid or dropped to null. Nothing is repaired, except
     float noise at the edges, so a hand-edited .kanvaz file cannot smuggle in
     a negative or oversized rectangle. A crop that covers the whole picture is
     the same as no crop, so it also becomes null. */
  function sanitize(c) {
    if (!c || typeof c !== 'object') return null;
    var x = c.x, y = c.y, w = c.w, h = c.h;
    if (!isNum(x) || !isNum(y) || !isNum(w) || !isNum(h)) return null;
    if (x < -EPS || y < -EPS || w <= 0 || h <= 0) return null;
    if (x + w > 1 + EPS || y + h > 1 + EPS) return null;
    x = Math.max(0, x); y = Math.max(0, y);
    w = Math.min(w, 1 - x); h = Math.min(h, 1 - y);
    if (w <= 0 || h <= 0) return null;
    if (x <= EPS && y <= EPS && w >= 1 - EPS && h >= 1 - EPS) return null;
    return { x: round6(x), y: round6(y), w: round6(w), h: round6(h) };
  }

  /* True for a well-formed crop that covers the whole picture. sanitize()
     turns that into null, the same as "no crop", so callers that must tell
     "clear it" from "garbage, refuse it" ask this first. */
  function isWholePicture(c) {
    if (!c || typeof c !== 'object') return false;
    if (!isNum(c.x) || !isNum(c.y) || !isNum(c.w) || !isNum(c.h)) return false;
    return c.x <= EPS && c.y <= EPS && c.w >= 1 - EPS && c.h >= 1 - EPS && c.w <= 1 + EPS && c.h <= 1 + EPS;
  }

  /* CSS object-view-box value for a crop, or '' when there is no crop. The
     view box crops the source before object-fit runs, so Cover still fills
     the frame and Contain still letterboxes, using only the cropped region. */
  function viewBoxCss(c) {
    var s = sanitize(c);
    if (!s) return '';
    var top = s.y * 100;
    var right = (1 - s.x - s.w) * 100;
    var bottom = (1 - s.y - s.h) * 100;
    var left = s.x * 100;
    function p(n) { return (Math.max(0, round6(n))) + '%'; }
    return 'inset(' + p(top) + ' ' + p(right) + ' ' + p(bottom) + ' ' + p(left) + ')';
  }

  /* Pixel size of the cropped region, for the readout and for Reset size. */
  function croppedSize(natW, natH, c) {
    var s = sanitize(c);
    if (!isNum(natW) || !isNum(natH) || natW <= 0 || natH <= 0) return { w: 0, h: 0 };
    if (!s) return { w: natW, h: natH };
    return { w: Math.max(1, Math.round(natW * s.w)), h: Math.max(1, Math.round(natH * s.h)) };
  }

  /* Source rectangle in picture pixels, for drawImage(img, sx, sy, sw, sh, ...). */
  function sourceRect(natW, natH, c) {
    var s = sanitize(c);
    if (!s) return { sx: 0, sy: 0, sw: natW, sh: natH };
    var sx = Math.round(natW * s.x), sy = Math.round(natH * s.y);
    var sw = Math.max(1, Math.round(natW * s.w)), sh = Math.max(1, Math.round(natH * s.h));
    if (sx + sw > natW) sw = natW - sx;
    if (sy + sh > natH) sh = natH - sy;
    return { sx: sx, sy: sy, sw: Math.max(1, sw), sh: Math.max(1, sh) };
  }

  /* Where the WHOLE picture would be drawn inside a card box so that the
     cropped region sits exactly where object-fit puts it. Used by the
     eyedropper, which draws the whole media element onto a scratch canvas. */
  function fullDrawRect(boxW, boxH, natW, natH, fit, c) {
    var size = croppedSize(natW, natH, c);
    var s = sanitize(c) || { x: 0, y: 0, w: 1, h: 1 };
    var scale = (fit === 'contain' ? Math.min : Math.max)(boxW / size.w, boxH / size.h);
    var regionW = size.w * scale, regionH = size.h * scale;
    var ox = (boxW - regionW) / 2, oy = (boxH - regionH) / 2;
    return {
      x: ox - s.x * natW * scale,
      y: oy - s.y * natH * scale,
      w: natW * scale,
      h: natH * scale
    };
  }

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  /* Moves or resizes a crop rectangle by a drag delta, in picture fractions.
     handle: 'move' or any of n s e w ne nw se sw. The rectangle stays inside
     the picture and keeps at least MIN_FRACTION on each edge. Free proportion,
     never locked to the picture's ratio. */
  function dragRect(rect, handle, dx, dy, minFraction) {
    var min = isNum(minFraction) ? minFraction : MIN_FRACTION;
    var l = rect.x, t = rect.y, r = rect.x + rect.w, b = rect.y + rect.h;
    if (handle === 'move') {
      var w = r - l, h = b - t;
      l = clamp(l + dx, 0, 1 - w); t = clamp(t + dy, 0, 1 - h);
      r = l + w; b = t + h;
    } else {
      if (handle.indexOf('w') !== -1) l = clamp(l + dx, 0, r - min);
      if (handle.indexOf('e') !== -1) r = clamp(r + dx, l + min, 1);
      if (handle.indexOf('n') !== -1) t = clamp(t + dy, 0, b - min);
      if (handle.indexOf('s') !== -1) b = clamp(b + dy, t + min, 1);
    }
    return { x: round6(l), y: round6(t), w: round6(r - l), h: round6(b - t) };
  }

  /* Same crop for a freshly drawn rectangle between two points (fractions). */
  function rectFromPoints(x0, y0, x1, y1) {
    var l = clamp(Math.min(x0, x1), 0, 1), r = clamp(Math.max(x0, x1), 0, 1);
    var t = clamp(Math.min(y0, y1), 0, 1), b = clamp(Math.max(y0, y1), 0, 1);
    return { x: round6(l), y: round6(t), w: round6(r - l), h: round6(b - t) };
  }

  /* Issue 46. When the card shrinks to the crop at the same scale, it must also move by what was cut
     from the left and top, so the kept part does not shift on the board. Returns the pixel move. */
  function shiftForCrop(prev, next, cardW, barlessH) {
    var p = sanitize(prev) || { x: 0, y: 0, w: 1, h: 1 }, n = sanitize(next) || { x: 0, y: 0, w: 1, h: 1 };
    return { dx: (n.x - p.x) * (cardW / p.w), dy: (n.y - p.y) * (barlessH / p.h) };
  }

  /* "1024 x 768" style label for the dialog readout. */
  function sizeLabel(natW, natH, c) {
    var s = croppedSize(natW, natH, c);
    return s.w + ' × ' + s.h;
  }

  return {
    MIN_FRACTION: MIN_FRACTION,
    sanitize: sanitize,
    isWholePicture: isWholePicture,
    viewBoxCss: viewBoxCss,
    croppedSize: croppedSize,
    sourceRect: sourceRect,
    fullDrawRect: fullDrawRect,
    dragRect: dragRect,
    rectFromPoints: rectFromPoints,
    shiftForCrop: shiftForCrop,
    sizeLabel: sizeLabel
  };

})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazCropUtils;
