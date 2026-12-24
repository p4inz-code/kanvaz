/* export-window.js (issue 69): the Export window, from the approved preview (demo/issue-previews). Choose the format
   (PNG, JPEG, WebP, PDF, SVG, ICO, BMP), the area (whole board, the selection, what you are looking at), the size as a
   multiple and the background (board colour, your own, or none; issue 78). Advanced folds out with an arrow: padding,
   quality, colour depth, greyscale, drawings and icon sizes, showing only what the chosen format can use. The picture on the right is drawn from the real cards in that area and the pixel
   size under it is measured by the same code that makes the file (KanvazCards.exportMeasure), so nothing shown is made up.
   The save window itself is still the system's until the Kanvaz file window exists (P4INZ_RULES.md, rule 1 exception). ES5. */

var KanvazExportWindow = (function() {

  var winEl = null, st = null, prevEl = null, sizeEl = null, parts = {};
  var PREFS = 'kanvaz-export-prefs';
  var ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function viewBounds() {
    var v = KanvazCanvas.getViewport();
    if (!v || !v.width || !v.height) return null;
    return { minX: -v.tx / v.scale, minY: -v.ty / v.scale, maxX: (v.width - v.tx) / v.scale, maxY: (v.height - v.ty) / v.scale };
  }
  function idsFor(area) {
    if (area === 'selection') return KanvazCards.getSelectedIds();
    return KanvazCards.getAllIds();
  }
  function canAlpha() {
    if (st.format === 'png') return st.depth !== 24;
    return st.format === 'webp' || st.format === 'svg' || st.format === 'ico';
  }
  function bgNow() { return st.bg === 'none' && !canAlpha() ? 'board' : st.bg; }
  function optsFor() {
    var bg = bgNow();
    var o = { scale: st.scale, transparent: bg === 'none', background: bg === 'custom' ? st.colour : null, padding: st.padding,
              quality: st.quality / 100, depth: st.depth, greyscale: st.grey, drawings: st.drawings, icoSizes: st.icoSizes.slice() };
    if (st.area === 'view') o.bounds = viewBounds();
    if (st.area === 'selection') o.selectionOnly = true;
    return o;
  }
  function loadPrefs() {
    var p = {};
    try { p = JSON.parse(localStorage.getItem(PREFS)) || {}; } catch (e) { p = {}; }
    return p;
  }
  function savePrefs() {
    try { localStorage.setItem(PREFS, JSON.stringify({ format: st.format, bg: st.bg, colour: st.colour, quality: st.quality, depth: st.depth, padding: st.padding, advanced: st.advanced, icoSizes: st.icoSizes })); } catch (e) { /* storage full or off: nothing to keep */ }
  }

  /* What can be chosen right now, with the word that says why not. */
  function availability() {
    var all = KanvazCards.getAllIds().length, sel = KanvazCards.getSelectedIds().length;
    var hasStrokes = typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.getStrokeCount && KanvazScratchBoard.getStrokeCount() > 0;
    return { whole: all > 0 || hasStrokes, selection: sel > 0, view: !!viewBounds() };
  }

  function rectsForPicture() {
    var rects = [], ids = idsFor(st.area === 'view' ? 'whole' : st.area), all = KanvazCards.serialise ? KanvazCards.serialise() : [];
    var want = {}; for (var i = 0; i < ids.length; i++) want[ids[i]] = true;
    for (var k = 0; k < all.length; k++) {
      var c = all[k];
      if (want[c.id] && c.w > 0 && c.h > 0 && typeof c.x === 'number') rects.push({ x: c.x, y: c.y, w: c.w, h: c.h, frame: !!c.frame });
    }
    return rects;
  }
  function paintPreview() {
    if (!prevEl) return;
    prevEl.innerHTML = '';
    var rects = rectsForPicture();
    if (st.area === 'view') { var vb = viewBounds(); if (vb) rects.push({ x: vb.minX, y: vb.minY, w: vb.maxX - vb.minX, h: vb.maxY - vb.minY, frame: true }); }
    if (typeof KanvazTemplatesWindow !== 'undefined') prevEl.appendChild(KanvazTemplatesWindow.drawShape({ rects: rects }));
    prevEl.appendChild(el('span', 'xw-m1')); prevEl.appendChild(el('span', 'xw-m2'));
    var o = optsFor();
    if (st.format === 'ico') o.scale = 1;
    var m = KanvazCards.exportMeasure(idsFor(st.area), o);
    sizeEl.textContent = !m ? 'Nothing to export in this area' : (st.format === 'ico' ? st.icoSizes.join(', ') + ' px squares' : m.width + ' × ' + m.height + ' px');
    var paint = bgNow() === 'custom' ? st.colour : null;
    prevEl.style.background = bgNow() === 'none' ? 'repeating-conic-gradient(var(--color-surface-2) 0 25%, var(--color-surface-3) 0 50%) 0 0 / 16px 16px' : (paint || 'var(--color-surface)');
    prevEl.style.filter = st.grey ? 'grayscale(1)' : '';
    if (goBtn) goBtn.disabled = !m;
  }

  var goBtn = null;

  function seg(label, items, key) {
    var wrap = el('div', 'sw-seg xw-seg'); wrap.setAttribute('role', 'radiogroup'); wrap.setAttribute('aria-label', label);
    var av = availability();
    for (var i = 0; i < items.length; i++) {
      (function(it) {
        var b = el('button', '', it[1]); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('data-v', it[0]);
        if (key === 'area' && !av[it[0]]) { b.disabled = true; b.title = it[0] === 'selection' ? 'Select some cards first' : 'Nothing here to export'; }
        b.addEventListener('click', function() { st[key] = it[0]; sync(); });
        wrap.appendChild(b);
      })(items[i]);
    }
    return wrap;
  }
  function paintSeg(wrap, value) {
    var bs = wrap.querySelectorAll('button');
    for (var k = 0; k < bs.length; k++) { var on = bs[k].getAttribute('data-v') === value; bs[k].className = on ? 'on' : ''; bs[k].setAttribute('aria-checked', String(on)); }
  }

  function row(label, ctl, id) {
    var r = el('div', 'xw-row'); var l = el('label', '', label); if (id) l.setAttribute('for', id);
    r.appendChild(l); r.appendChild(ctl); return r;
  }
  function number(id, label, min, max, step, value, apply) {
    var n = document.createElement('input'); n.type = 'number'; n.id = id; n.min = min; n.max = max; n.step = step; n.value = value; n.className = 'xw-num'; n.setAttribute('aria-label', label);
    function take(tidy) {
      var v = parseFloat(n.value);
      if (!isFinite(v) || v < min) { if (!tidy) return; v = value; n.value = String(value); }
      apply(Math.min(max, v)); if (tidy && v > max) n.value = String(max);
      sync();
    }
    n.addEventListener('input', function() { take(false); });
    n.addEventListener('change', function() { take(true); });
    return n;
  }
  function toggle(label, key) {
    var sw = el('button', 'sw-switch'); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-label', label);
    sw.addEventListener('click', function() { st[key] = !st[key]; sync(); });
    return sw;
  }
  function paintSwitch(sw, on) { sw.className = 'sw-switch' + (on ? ' on' : ''); sw.setAttribute('aria-checked', String(on)); }
  function dropdown(id, label, items, apply) {
    var sel = document.createElement('select'); sel.id = id; sel.setAttribute('aria-label', label);
    for (var i = 0; i < items.length; i++) { var o = document.createElement('option'); o.value = items[i][0]; o.textContent = items[i][1]; sel.appendChild(o); }
    sel.addEventListener('change', function() { apply(sel.value); sync(); });
    return sel;
  }

  function openPicker() {
    var r = parts.chip.getBoundingClientRect();
    KanvazColorPicker.open(Math.min(r.right + 8, window.innerWidth - 240), r.top, st.colour, {
      onChange: function(hex) { if (!st) return; st.colour = hex; sync(); },
      onCommit: function(hex) { if (!st) return; st.colour = hex; sync(); }
    });
  }

  /* Advanced: a full-width header with a turning arrow, like the fold-out sections in Maya. */
  function buildAdvanced() {
    var box = el('div', 'xw-adv');
    var head = el('button', 'xw-advh'); head.type = 'button'; head.id = 'xw-advh';
    head.appendChild(el('span', 'xw-arrow')); head.appendChild(el('span', '', 'Advanced'));
    var body = el('div', 'xw-advb'); body.id = 'xw-advb'; head.setAttribute('aria-controls', 'xw-advb');
    head.addEventListener('click', function() { st.advanced = !st.advanced; sync(); });

    parts.padding = number('xw-pad', 'Padding around, in pixels', 0, 1000, 5, st.padding, function(v) { st.padding = Math.round(v); });
    parts.paddingRow = row('Padding', parts.padding, 'xw-pad'); body.appendChild(parts.paddingRow);

    var q = el('div', 'xw-bg');
    parts.quality = document.createElement('input'); parts.quality.type = 'range'; parts.quality.min = 10; parts.quality.max = 100; parts.quality.step = 1; parts.quality.id = 'xw-q'; parts.quality.value = st.quality; parts.quality.setAttribute('aria-label', 'Quality');
    parts.quality.addEventListener('input', function() { st.quality = parseInt(parts.quality.value, 10); sync(); });
    parts.qv = el('span', 'xw-mono'); q.appendChild(parts.quality); q.appendChild(parts.qv);
    parts.qualityRow = row('Quality', q, 'xw-q'); body.appendChild(parts.qualityRow);

    parts.depthPng = dropdown('xw-depth-png', 'Colour depth', [['32', '32-bit, with transparency'], ['24', '24-bit'], ['8', '8-bit, 256 colours']], function(v) { st.depth = parseInt(v, 10); });
    parts.depthPngRow = row('Colour depth', parts.depthPng); body.appendChild(parts.depthPngRow);
    parts.depthBmp = dropdown('xw-depth-bmp', 'Colour depth', [['24', '24-bit'], ['8', '8-bit, 256 colours']], function(v) { st.depth = parseInt(v, 10); });
    parts.depthBmpRow = row('Colour depth', parts.depthBmp); body.appendChild(parts.depthBmpRow);

    var sizes = el('div', 'sw-seg xw-seg xw-sizes'); sizes.setAttribute('role', 'group'); sizes.setAttribute('aria-label', 'Icon sizes');
    for (var i = 0; i < ICO_SIZES.length; i++) {
      (function(size) {
        var b = el('button', '', String(size)); b.type = 'button'; b.setAttribute('data-v', String(size));
        b.addEventListener('click', function() {
          var at = st.icoSizes.indexOf(size);
          if (at === -1) st.icoSizes.push(size); else if (st.icoSizes.length > 1) st.icoSizes.splice(at, 1);
          st.icoSizes.sort(function(x, y) { return x - y; });
          sync();
        });
        sizes.appendChild(b);
      })(ICO_SIZES[i]);
    }
    parts.sizes = sizes; parts.sizesRow = row('Icon sizes', sizes); body.appendChild(parts.sizesRow);

    parts.drawings = toggle('Include drawings', 'drawings'); parts.drawingsRow = row('Drawings', parts.drawings); body.appendChild(parts.drawingsRow);
    parts.grey = toggle('Greyscale', 'grey'); body.appendChild(row('Greyscale', parts.grey));

    parts.advHead = head; parts.advBody = body;
    box.appendChild(head); box.appendChild(body);
    return box;
  }

  /* Puts every control in step with the choices, and hides what the format cannot use. */
  function sync() {
    if (!winEl) return;
    var f = st.format, bg = bgNow();
    paintSeg(parts.area, st.area);
    paintSeg(parts.bg, bg);
    parts.bg.querySelector('[data-v="none"]').disabled = !canAlpha();
    parts.note.textContent = canAlpha() ? (f === 'svg' ? 'Cards stay shapes and text. Drawings go in as a picture.' : '')
      : (f === 'pdf' ? 'A PDF is always painted.' : f === 'png' ? '24-bit has no transparency.' : f.toUpperCase() + ' has no transparency.');
    parts.chipRow.style.visibility = bg === 'custom' ? 'visible' : 'hidden';
    parts.chip.style.background = st.colour; parts.hex.textContent = st.colour.toUpperCase();
    parts.scaleRow.style.display = f === 'ico' ? 'none' : '';
    parts.paddingRow.style.display = st.area === 'view' ? 'none' : '';
    parts.qualityRow.style.display = (f === 'jpeg' || f === 'webp' || f === 'pdf') ? '' : 'none';
    parts.qv.textContent = st.quality + '%';
    parts.depthPngRow.style.display = f === 'png' ? '' : 'none';
    parts.depthBmpRow.style.display = f === 'bmp' ? '' : 'none';
    parts.depthPng.value = String(st.depth);
    parts.depthBmp.value = st.depth === 8 ? '8' : '24';
    parts.sizesRow.style.display = f === 'ico' ? '' : 'none';
    var bs = parts.sizes.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) { var on = st.icoSizes.indexOf(parseInt(bs[i].getAttribute('data-v'), 10)) !== -1; bs[i].className = on ? 'on' : ''; bs[i].setAttribute('aria-pressed', String(on)); }
    parts.drawingsRow.style.display = st.area === 'selection' ? 'none' : '';
    paintSwitch(parts.drawings, st.drawings); paintSwitch(parts.grey, st.grey);
    parts.advBody.style.display = st.advanced ? '' : 'none';
    parts.advHead.setAttribute('aria-expanded', String(st.advanced));
    paintPreview();
  }

  function doExport() {
    var ids = idsFor(st.area);
    var o = optsFor();
    var fmt = st.format;
    close();
    KanvazCards.exportAsImage(ids, fmt, o);
  }

  function onKey(e) {
    if (!winEl) return;
    if (document.querySelector('#dialog-overlay.visible')) return;
    if (document.querySelector('.kz-dd-list')) return;
    if (typeof KanvazColorPicker !== 'undefined' && KanvazColorPicker.isOpen()) return;
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
    if (e.key === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); if (goBtn && !goBtn.disabled) doExport(); }
  }

  function open() {
    if (winEl) return;
    var av = availability();
    if (!av.whole && !av.selection) { if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Nothing on this board to export', 'error'); return; }
    var p = loadPrefs();
    var keep = [];
    for (var s = 0; s < ICO_SIZES.length; s++) if (p.icoSizes && p.icoSizes.indexOf(ICO_SIZES[s]) !== -1) keep.push(ICO_SIZES[s]);
    st = {
      format: ['png', 'jpeg', 'webp', 'pdf', 'svg', 'ico', 'bmp'].indexOf(p.format) !== -1 ? p.format : 'png',
      area: KanvazCards.getSelectedIds().length > 1 ? 'selection' : 'whole', scale: 1,
      bg: p.bg === 'custom' || p.bg === 'none' ? p.bg : 'board',
      colour: /^#[0-9a-f]{6}$/i.test(p.colour) ? p.colour : '#f4efe6',
      quality: p.quality >= 10 && p.quality <= 100 ? p.quality : 92,
      depth: p.depth === 24 || p.depth === 8 ? p.depth : 32,
      padding: p.padding >= 0 && p.padding <= 1000 ? p.padding : 40,
      grey: false, drawings: true, advanced: !!p.advanced, icoSizes: keep.length ? keep : [16, 32, 48, 256]
    };
    if (!av.whole) st.area = 'selection';
    winEl = el('div', 'sw-win tw-win xw-win'); winEl.setAttribute('role', 'dialog'); winEl.setAttribute('aria-label', 'Export board');
    var hd = el('div', 'sw-hd'); hd.appendChild(el('h2', '', 'Export board'));
    var x = el('button', 'sw-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close Export'); x.addEventListener('click', close); hd.appendChild(x);
    winEl.appendChild(hd); winEl.appendChild(el('div', 'sw-rule'));
    var mid = el('div', 'xw-mid'), opt = el('div', 'xw-opt');
    var format = dropdown('xw-format', 'Format', [['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP'], ['pdf', 'PDF'], ['svg', 'SVG'], ['ico', 'ICO (icon)'], ['bmp', 'BMP']], function(v) { st.format = v; });
    format.value = st.format;
    opt.appendChild(row('Format', format));
    parts.area = seg('Area', [['whole', 'Whole board'], ['selection', 'Selection'], ['view', 'View']], 'area');
    opt.appendChild(row('Area', parts.area));
    parts.scaleRow = row('Size ×', number('xw-scale', 'Size as a multiple', 0.5, 8, 0.5, 1, function(v) { st.scale = v; }), 'xw-scale');
    opt.appendChild(parts.scaleRow);
    parts.bg = seg('Background', [['board', 'Board colour'], ['custom', 'Custom'], ['none', 'None']], 'bg');
    opt.appendChild(row('Background', parts.bg));
    var line = el('div', 'xw-bg');
    parts.chip = el('button', 'xw-chip'); parts.chip.type = 'button'; parts.chip.setAttribute('aria-label', 'Pick the background colour'); parts.chip.addEventListener('click', openPicker);
    parts.hex = el('span', 'xw-mono'); line.appendChild(parts.chip); line.appendChild(parts.hex);
    parts.chipRow = row('', line); opt.appendChild(parts.chipRow);
    parts.note = el('p', 'xw-note'); opt.appendChild(parts.note);
    opt.appendChild(buildAdvanced());
    mid.appendChild(opt);
    var pv = el('div', 'xw-pv'); prevEl = el('div', 'xw-pic'); sizeEl = el('div', 'xw-size', ' '); pv.appendChild(prevEl); pv.appendChild(sizeEl); mid.appendChild(pv);
    winEl.appendChild(mid);
    var ft = el('div', 'tw-foot');
    ft.appendChild(el('span', 'tw-hint', 'Enter exports, Esc cancels.')); ft.appendChild(el('span', 'tw-sp'));
    var cancel = el('button', 'tw-btn', 'Cancel'); cancel.type = 'button'; cancel.addEventListener('click', close);
    goBtn = el('button', 'tw-btn tw-go', 'Export'); goBtn.type = 'button'; goBtn.addEventListener('click', doExport);
    ft.appendChild(cancel); ft.appendChild(goBtn); winEl.appendChild(ft);
    document.body.appendChild(winEl);
    goBtn.style.color = inkFor();
    document.addEventListener('keydown', onKey, true);
    sync();
    goBtn.focus();
  }

  function inkFor() {
    var m = String(getComputedStyle(winEl).getPropertyValue('--color-accent')).trim(), r = 157, g = 127, b = 255;
    if (/^#[0-9a-f]{6}$/i.test(m)) { r = parseInt(m.substr(1, 2), 16); g = parseInt(m.substr(3, 2), 16); b = parseInt(m.substr(5, 2), 16); }
    function ch(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
    return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#0b0b0e' : '#ffffff';
  }

  function close() {
    if (!winEl) return;
    savePrefs();
    document.removeEventListener('keydown', onKey, true);
    if (typeof KanvazColorPicker !== 'undefined' && KanvazColorPicker.isOpen()) KanvazColorPicker.close(false);
    if (typeof KanvazParts !== 'undefined') KanvazParts.closeList();
    if (winEl.parentNode) winEl.parentNode.removeChild(winEl);
    winEl = st = prevEl = sizeEl = goBtn = null; parts = {};
  }
  function isOpen() { return !!winEl; }

  return { open: open, close: close, isOpen: isOpen };
})();
