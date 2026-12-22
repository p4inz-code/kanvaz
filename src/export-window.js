/* export-window.js (issue 69): the Export window, from the approved preview (demo/issue-previews). Choose the format
   (PNG, JPEG, WebP, PDF), the area (whole board, the selection, what you are looking at), the size as a multiple, and
   whether the board colour is painted behind. The picture on the right is drawn from the real cards in that area and the pixel
   size under it is measured by the same code that makes the file (KanvazCards.exportMeasure), so nothing shown is made up.
   The save window itself is still the system's until the Kanvaz file window exists (P4INZ_RULES.md, rule 1 exception). ES5. */

var KanvazExportWindow = (function() {

  var winEl = null, st = null, prevEl = null, sizeEl = null, notes = {};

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
  function optsFor() {
    var o = { scale: st.scale, transparent: !st.paint };
    if (st.area === 'view') o.bounds = viewBounds();
    if (st.area === 'selection') o.selectionOnly = true;
    return o;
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
    var m = KanvazCards.exportMeasure(idsFor(st.area), optsFor());
    sizeEl.textContent = m ? (m.width + ' × ' + m.height + ' px') : 'Nothing to export in this area';
    if (goBtn) goBtn.disabled = !m;
  }

  var goBtn = null;

  function seg(label, items, key) {
    var wrap = el('div', 'sw-seg xw-seg'); wrap.setAttribute('role', 'radiogroup'); wrap.setAttribute('aria-label', label);
    var av = availability();
    for (var i = 0; i < items.length; i++) {
      (function(it) {
        var enabled = key !== 'area' || av[it[0]];
        var b = el('button', st[key] === it[0] ? 'on' : '', it[1]); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(st[key] === it[0]));
        if (!enabled) { b.disabled = true; b.title = it[0] === 'selection' ? 'Select some cards first' : 'Nothing here to export'; }
        b.addEventListener('click', function() {
          st[key] = it[0];
          var bs = wrap.querySelectorAll('button');
          for (var k = 0; k < bs.length; k++) { var on = bs[k] === b; bs[k].className = on ? 'on' : ''; bs[k].setAttribute('aria-checked', String(on)); }
          sync();
        });
        wrap.appendChild(b);
      })(items[i]);
    }
    return wrap;
  }

  function row(label, ctl, id) {
    var r = el('div', 'xw-row'); var l = el('label', '', label); if (id) l.setAttribute('for', id);
    r.appendChild(l); r.appendChild(ctl); return r;
  }

  function sync() {
    var canAlpha = st.format === 'png' || st.format === 'webp';
    if (notes.bg) { notes.bg.textContent = canAlpha ? '' : (st.format === 'pdf' ? 'A PDF is always painted.' : 'JPEG has no transparency, so the board colour is always painted.'); }
    if (notes.sw) { notes.sw.disabled = !canAlpha; notes.sw.setAttribute('aria-checked', String(canAlpha ? st.paint : true)); notes.sw.className = 'sw-switch' + ((canAlpha ? st.paint : true) ? ' on' : ''); }
    paintPreview();
  }

  function doExport() {
    var ids = idsFor(st.area);
    var o = optsFor();
    var fmt = st.format;
    if (fmt === 'jpeg' || fmt === 'pdf') o.transparent = false;
    close();
    KanvazCards.exportAsImage(ids, fmt, o);
  }

  function onKey(e) {
    if (!winEl) return;
    if (document.querySelector('#dialog-overlay.visible')) return;
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
    if (e.key === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); if (goBtn && !goBtn.disabled) doExport(); }
  }

  function open() {
    if (winEl) return;
    var av = availability();
    if (!av.whole && !av.selection) { if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Nothing on this board to export', 'error'); return; }
    st = { format: 'png', area: KanvazCards.getSelectedIds().length > 1 ? 'selection' : 'whole', scale: 1, paint: true };
    if (!av.whole) st.area = 'selection';
    winEl = el('div', 'sw-win tw-win xw-win'); winEl.setAttribute('role', 'dialog'); winEl.setAttribute('aria-label', 'Export board');
    var hd = el('div', 'sw-hd'); hd.appendChild(el('h2', '', 'Export board'));
    var x = el('button', 'sw-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close Export'); x.addEventListener('click', close); hd.appendChild(x);
    winEl.appendChild(hd); winEl.appendChild(el('div', 'sw-rule'));
    var mid = el('div', 'xw-mid'), opt = el('div', 'xw-opt');
    opt.appendChild(row('Format', seg('Format', [['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP'], ['pdf', 'PDF']], 'format')));
    opt.appendChild(row('Area', seg('Area', [['whole', 'Whole board'], ['selection', 'Selection'], ['view', 'View']], 'area')));
    var num = document.createElement('input'); num.type = 'number'; num.id = 'xw-scale'; num.min = 0.5; num.max = 8; num.step = 0.5; num.value = 1; num.className = 'xw-num'; num.setAttribute('aria-label', 'Size as a multiple');
    num.addEventListener('input', function() { var v = parseFloat(num.value); if (isFinite(v) && v > 0) { st.scale = Math.min(8, v); paintPreview(); } });
    num.addEventListener('change', function() { var v = parseFloat(num.value); if (!isFinite(v) || v <= 0) { v = 1; num.value = '1'; } st.scale = Math.min(8, v); paintPreview(); });
    opt.appendChild(row('Size ×', num, 'xw-scale'));
    var sw = el('button', 'sw-switch on'); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', 'true'); sw.setAttribute('aria-label', 'Paint the board colour behind');
    sw.addEventListener('click', function() { st.paint = !st.paint; sw.className = 'sw-switch' + (st.paint ? ' on' : ''); sw.setAttribute('aria-checked', String(st.paint)); paintPreview(); });
    notes.sw = sw;
    var bgWrap = el('div', 'xw-bg'); bgWrap.appendChild(sw); bgWrap.appendChild(el('span', '', 'Board colour behind')); opt.appendChild(row('Background', bgWrap));
    notes.bg = el('p', 'xw-note'); opt.appendChild(notes.bg);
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
    document.removeEventListener('keydown', onKey, true);
    if (winEl.parentNode) winEl.parentNode.removeChild(winEl);
    winEl = st = prevEl = sizeEl = goBtn = null; notes = {};
  }
  function isOpen() { return !!winEl; }

  return { open: open, close: close, isOpen: isOpen };
})();
