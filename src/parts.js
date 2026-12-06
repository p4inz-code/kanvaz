/* parts.js — Kanvaz's own form parts. Rule 1 of P4INZ_RULES.md: nothing is drawn by the operating system.
   One module upgrades every form control in the app, now and later, so no screen has to be rewritten:
   - <select> becomes our drop-down (arrow keys, Enter, Esc, type a letter; opens with a clipped reveal);
   - <input type="color"> opens KanvazColorPicker instead of the system colour window;
   - <input type="number"> can be dragged by its box and by its label (Shift fine, Ctrl coarse);
   - checkbox and range are drawn by CSS in parts.css.
   The real element stays in the page as the source of truth, so every existing 'change' / 'input' listener
   keeps working. ES5 only. */

var KanvazParts = (function() {

  var openList = null;

  function closeList() {
    if (openList && openList.parentNode) openList.parentNode.removeChild(openList);
    if (openList && openList._btn) openList._btn.classList.remove('open');
    openList = null;
  }

  /* ── drop-down ── */

  function labelOf(sel) {
    var o = sel.options[sel.selectedIndex];
    return o ? o.textContent : '';
  }

  function enhanceSelect(sel) {
    if (sel._kzDone || sel.multiple || sel.size > 1) return;
    sel._kzDone = true;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kz-dd ' + (sel.className || '');
    btn.setAttribute('aria-haspopup', 'listbox');
    var txt = document.createElement('span');
    var arrow = document.createElement('span');
    arrow.className = 'kz-dd-arrow';
    btn.appendChild(txt); btn.appendChild(arrow);
    sel.style.display = 'none';
    sel.parentNode.insertBefore(btn, sel);
    btn._sel = sel;

    function sync() {
      txt.textContent = labelOf(sel);
      btn.disabled = sel.disabled;
    }
    /* Code that sets select.value or selectedIndex later still shows the right words. */
    var proto = Object.getPrototypeOf(sel);
    var vd = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    var sd = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
    try {
      Object.defineProperty(sel, 'value', { get: function() { return vd.get.call(sel); }, set: function(v) { vd.set.call(sel, v); sync(); }, configurable: true });
      Object.defineProperty(sel, 'selectedIndex', { get: function() { return sd.get.call(sel); }, set: function(v) { sd.set.call(sel, v); sync(); }, configurable: true });
    } catch (e) { /* label refreshes on open instead */ }
    sel.addEventListener('change', sync);
    new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true });
    sync();

    btn.addEventListener('click', function(e) {
      e.preventDefault(); e.stopPropagation();
      if (openList && openList._btn === btn) { closeList(); return; }
      openFor(btn, sel);
    });
    btn.addEventListener('keydown', function(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        if (!openList) openFor(btn, sel);
      }
    });
  }

  function openFor(btn, sel) {
    closeList();
    var list = document.createElement('div');
    list.className = 'kz-dd-list';
    list.setAttribute('role', 'listbox');
    var items = [], cur = sel.selectedIndex, hv = cur;
    for (var i = 0; i < sel.options.length; i++) {
      (function(i) {
        var o = sel.options[i];
        if (o.hidden) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'kz-dd-item' + (i === cur ? ' cur' : '');
        b.textContent = o.textContent;
        b.disabled = o.disabled;
        b.addEventListener('mouseenter', function() { setHv(i); });
        b.addEventListener('click', function(e) { e.stopPropagation(); pick(i); });
        list.appendChild(b);
        items[i] = b;
      })(i);
    }
    function setHv(i) {
      if (items[hv]) items[hv].classList.remove('hv');
      hv = i;
      if (items[hv]) { items[hv].classList.add('hv'); items[hv].scrollIntoView({ block: 'nearest' }); }
    }
    function pick(i) {
      closeList();
      if (sel.selectedIndex !== i) {
        sel.selectedIndex = i;
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      btn.focus();
    }
    list._pick = pick;
    list._key = function(e) {
      var k = e.key, n = sel.options.length;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); closeList(); btn.focus(); return; }
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        var d = k === 'ArrowDown' ? 1 : -1, j = hv;
        do { j += d; } while (j >= 0 && j < n && !items[j]);
        if (j >= 0 && j < n) setHv(j);
        return;
      }
      if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); if (items[hv]) pick(hv); return; }
      if (k.length === 1) {
        for (var j2 = 1; j2 <= n; j2++) {
          var idx = (hv + j2) % n;
          if (items[idx] && sel.options[idx].textContent.toLowerCase().indexOf(k.toLowerCase()) === 0) { e.stopPropagation(); setHv(idx); break; }
        }
      }
    };
    document.body.appendChild(list);
    var r = btn.getBoundingClientRect();
    list.style.minWidth = r.width + 'px';
    var lh = Math.min(list.scrollHeight, 280);
    var below = window.innerHeight - r.bottom - 8;
    var up = below < lh && r.top > below;
    list.style.left = Math.max(4, Math.min(r.left, window.innerWidth - list.offsetWidth - 4)) + 'px';
    list.style.top = (up ? Math.max(4, r.top - lh - 4) : r.bottom + 4) + 'px';
    list.style.maxHeight = Math.max(120, up ? r.top - 12 : below) + 'px';
    list._btn = btn;
    btn.classList.add('open');
    openList = list;
    setHv(cur);
    /* Open with a clipped reveal. Reduced motion shows it at once. */
    requestAnimationFrame(function() { list.classList.add('on'); });
  }

  document.addEventListener('mousedown', function(e) {
    if (openList && !openList.contains(e.target) && !(openList._btn && openList._btn.contains(e.target))) closeList();
  }, true);
  document.addEventListener('keydown', function(e) { if (openList) openList._key(e); }, true);
  window.addEventListener('blur', closeList);
  window.addEventListener('resize', closeList);
  document.addEventListener('wheel', function(e) { if (openList && !openList.contains(e.target)) closeList(); }, true);

  /* ── colour inputs ── */

  function enhanceColor(inp) {
    if (inp._kzDone) return;
    inp._kzDone = true;
    inp.addEventListener('click', function(e) {
      e.preventDefault();
      if (!window.KanvazColorPicker) return;
      var r = inp.getBoundingClientRect();
      var start = inp.value;
      KanvazColorPicker.open(Math.min(r.left, window.innerWidth - 230), r.bottom + 6, inp.value || '#000000', {
        onChange: function(hex) { inp.value = hex; inp.dispatchEvent(new Event('input', { bubbles: true })); },
        onCommit: function(hex) { inp.value = hex; if (hex.toLowerCase() !== String(start).toLowerCase()) inp.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    });
    inp.addEventListener('keydown', function(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
  }

  /* ── number boxes: drag the box or its label ── */

  function labelFor(inp) {
    if (inp.id) { var l = document.querySelector('label[for="' + inp.id + '"]'); if (l) return l; }
    var p = inp.closest('label');
    if (p) return p;
    var prev = inp.previousElementSibling;
    if (prev && /^(SPAN|LABEL|DIV)$/.test(prev.tagName) && !prev.querySelector('input,select,button') && prev.textContent.length < 24) return prev;
    return null;
  }

  function scrub(inp, startEvent, isLabel) {
    var x0 = startEvent.clientX, v0 = parseFloat(inp.value) || 0, moved = false;
    var step = parseFloat(inp.step) || 1;
    var mn = inp.min !== '' ? parseFloat(inp.min) : -Infinity, mx = inp.max !== '' ? parseFloat(inp.max) : Infinity;
    function mv(ev) {
      var dx = ev.clientX - x0;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      document.body.classList.add('kz-scrub');
      var f = ev.shiftKey ? 0.1 : (ev.ctrlKey ? 10 : 1);
      var v = v0 + dx * step * f;
      v = Math.max(mn, Math.min(mx, Math.round(v / step) * step));
      var d = (String(step).split('.')[1] || '').length;
      inp.value = v.toFixed(d);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function up() {
      document.removeEventListener('mousemove', mv, true);
      document.removeEventListener('mouseup', up, true);
      document.body.classList.remove('kz-scrub');
      if (moved) inp.dispatchEvent(new Event('change', { bubbles: true }));
      else if (!isLabel) { inp.focus(); inp.select(); }
    }
    document.addEventListener('mousemove', mv, true);
    document.addEventListener('mouseup', up, true);
  }

  function enhanceNumber(inp) {
    if (inp._kzDone) return;
    inp._kzDone = true;
    inp.classList.add('kz-num');
    inp.addEventListener('mousedown', function(e) {
      if (document.activeElement === inp || e.button !== 0) return;
      e.preventDefault();
      scrub(inp, e, false);
    });
    var lab = labelFor(inp);
    if (lab && !lab._kzDrag) {
      lab._kzDrag = true;
      lab.classList.add('kz-drag-label');
      lab.addEventListener('mousedown', function(e) {
        if (e.button !== 0 || e.target.closest('input,select,button')) return;
        e.preventDefault();
        scrub(inp, e, true);
      });
    }
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    var s = root.querySelectorAll('select, input[type="color"], input[type="number"]');
    for (var i = 0; i < s.length; i++) {
      var n = s[i];
      if (n.tagName === 'SELECT') enhanceSelect(n);
      else if (n.type === 'color') enhanceColor(n);
      else enhanceNumber(n);
    }
  }

  function start() {
    scan(document);
    new MutationObserver(function(muts) {
      for (var i = 0; i < muts.length; i++) {
        for (var j = 0; j < muts[i].addedNodes.length; j++) {
          var n = muts[i].addedNodes[j];
          if (n.nodeType !== 1) continue;
          if (n.matches && n.matches('select, input[type="color"], input[type="number"]')) scan({ querySelectorAll: function() { return [n]; } });
          else scan(n);
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  /* ── Text protection: stop a selection from starting anywhere that is not a field, a log or an error message.
     The CSS in main.css does the same for the eye; this stops a drag that starts in one place and sweeps across. ── */
  var SELECTABLE = 'input, textarea, [contenteditable="true"], [contenteditable=""], .selectable, .toast.error, .toast.warning, .kz-error, .update-error, .sw-msg, .sw-read';
  document.addEventListener('selectstart', function(e) {
    var n = e.target && e.target.nodeType === 3 ? e.target.parentNode : e.target;
    if (n && n.closest && n.closest(SELECTABLE)) return;
    e.preventDefault();
  }, true);
  document.addEventListener('dragstart', function(e) {
    var n = e.target && e.target.nodeType === 3 ? e.target.parentNode : e.target;
    if (n && n.closest && n.closest('input, textarea, .selectable, [draggable="true"]')) return;
    if (n && (n.tagName === 'IMG' || n.tagName === 'A' || n.tagName === 'SVG')) e.preventDefault();
  }, true);

  return { scan: scan, closeList: closeList };


})();

if (typeof window !== 'undefined') { window.KanvazParts = KanvazParts; }
