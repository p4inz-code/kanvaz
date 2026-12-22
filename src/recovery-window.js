/* recovery-window.js (9.9.16): "Welcome back", shown after Kanvaz closed without saving. A window in the Kanvaz look instead of
   a one-line strip: every recovered board with a picture of its layout, its card count, and when the backup was written.
   Restore loads it. Discard throws it away, and asks once more first because it cannot be undone. Escape closes the window and
   keeps the backup for next time. Everything shown is read from the backup itself. ES5. */

var KanvazRecoveryWindow = (function() {

  var winEl = null, data = null, restoreFn = null, discardFn = null;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function rectsOf(cards) {
    var out = [];
    for (var k = 0; k < (cards || []).length; k++) {
      var c = cards[k];
      if (c && typeof c.x === 'number' && typeof c.y === 'number' && c.w > 0 && c.h > 0) out.push({ x: c.x, y: c.y, w: c.w, h: c.h, frame: !!c.frame });
    }
    return out;
  }

  function inkFor() {
    var m = String(getComputedStyle(winEl || document.body).getPropertyValue('--color-accent')).trim(), r = 157, g = 127, b = 255;
    if (/^#[0-9a-f]{6}$/i.test(m)) { r = parseInt(m.substr(1, 2), 16); g = parseInt(m.substr(3, 2), 16); b = parseInt(m.substr(5, 2), 16); }
    function ch(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
    return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#0b0b0e' : '#ffffff';
  }

  function onKey(e) {
    if (!winEl) return;
    if (document.querySelector('#dialog-overlay.visible')) return;   /* a question is open: Escape belongs to it */
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
  }

  /* backup: the parsed recovery file. whenText: how long ago it was written, or ''. */
  function open(backup, whenText, onRestore, onDiscard) {
    if (winEl) return;
    data = backup; restoreFn = onRestore; discardFn = onDiscard;
    winEl = el('div', 'sw-win tw-win rw-win'); winEl.setAttribute('role', 'dialog'); winEl.setAttribute('aria-label', 'Welcome back');
    var hd = el('div', 'sw-hd'); hd.appendChild(el('h2', '', 'Welcome back'));
    winEl.appendChild(hd); winEl.appendChild(el('div', 'sw-rule'));
    var total = 0, boards = backup.boards || [];
    winEl.appendChild(el('p', 'rw-lead', 'Kanvaz closed unexpectedly, but your work was kept' + (whenText ? ' (saved ' + whenText + ')' : '') + '. Nothing is lost.'));
    var list = el('div', 'bw-list');
    for (var i = 0; i < boards.length; i++) {
      var b = boards[i] || {}, cards = Array.isArray(b.cards) ? b.cards : [];
      total += cards.length;
      var row = el('div', 'bw-row rw-row');
      var th = el('span', 'bw-th');
      if (typeof KanvazTemplatesWindow !== 'undefined') th.appendChild(KanvazTemplatesWindow.drawShape({ rects: rectsOf(cards) }));
      var txt = el('span', 'bw-t'); txt.appendChild(el('b', 'bw-name', String(b.name || ('Board ' + (i + 1)))));
      txt.appendChild(el('small', '', cards.length + (cards.length === 1 ? ' card' : ' cards')));
      row.appendChild(th); row.appendChild(txt); list.appendChild(row);
    }
    winEl.appendChild(list);
    var foot = el('div', 'tw-foot');
    var hint = el('span', 'tw-hint', boards.length + (boards.length === 1 ? ' board, ' : ' boards, ') + total + (total === 1 ? ' card. ' : ' cards. ') + 'Esc decides later.');
    foot.appendChild(hint); foot.appendChild(el('span', 'tw-sp'));
    var dis = el('button', 'tw-btn tw-bad', 'Discard'); dis.type = 'button';
    var armed = false;
    dis.addEventListener('click', function() {
      if (!armed) { armed = true; dis.textContent = 'Discard for good?'; hint.textContent = 'The backup is deleted and cannot be brought back. Press again to confirm.'; return; }
      var f = discardFn; close(); if (f) f();
    });
    var res = el('button', 'tw-btn tw-go', 'Restore'); res.type = 'button';
    res.addEventListener('click', function() { var f = restoreFn; close(); if (f) f(); });
    foot.appendChild(dis); foot.appendChild(res);
    winEl.appendChild(foot);
    document.body.appendChild(winEl);
    res.style.color = inkFor();   /* after it is in the page, so the theme's accent can be read */
    document.addEventListener('keydown', onKey, true);
    res.focus();
  }

  function close() {
    if (!winEl) return;
    document.removeEventListener('keydown', onKey, true);
    if (winEl.parentNode) winEl.parentNode.removeChild(winEl);
    winEl = data = restoreFn = discardFn = null;
  }

  function isOpen() { return !!winEl; }

  return { open: open, close: close, isOpen: isOpen };
})();
