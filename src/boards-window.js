/* boards-window.js (9.9.16): the Boards page. Every board in this file in a window of its own, with a real picture of each
   (one rectangle per card, at its own position), search, sort, rename in place, delete, New board, Open file and Templates.
   The data comes from boards.js (listBoardsForPage). Nothing is made up. ES5. */

var KanvazBoardsWindow = (function() {

  var winEl = null, listEl = null, searchEl = null, footEl = null;
  var query = '', sort = 'order', renamingId = null;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function items() {
    var all = KanvazBoards.listBoardsForPage(), out = [], i;
    for (i = 0; i < all.length; i++) {
      var b = all[i];
      if (query) {
        var words = query.split(/\s+/), ok = true;
        for (var w = 0; w < words.length; w++) if (words[w] && b.name.toLowerCase().indexOf(words[w]) === -1) { ok = false; break; }
        if (!ok) continue;
      }
      out.push(b);
    }
    if (sort === 'name') out.sort(function(a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0; });
    return { shown: out, total: all.length };
  }

  function render() {
    if (!listEl) return;
    listEl.innerHTML = '';
    var r = items();
    if (!r.shown.length) { listEl.appendChild(el('div', 'tw-empty', 'No board has that in its name.')); renderFoot(r.total); return; }
    for (var i = 0; i < r.shown.length; i++) {
      (function(b) {
        var row = el('div', 'bw-row' + (b.active ? ' on' : ''));
        var th = el('span', 'bw-th');
        if (typeof KanvazTemplatesWindow !== 'undefined') th.appendChild(KanvazTemplatesWindow.drawShape({ rects: b.rects }));
        var open = el('button', 'bw-open'); open.type = 'button';
        open.setAttribute('aria-label', 'Open ' + b.name);
        var nm;
        if (renamingId === b.id) {
          nm = document.createElement('input'); nm.type = 'text'; nm.value = b.name; nm.className = 'bw-name'; nm.maxLength = 80; nm.setAttribute('aria-label', 'Board name');
          var done = false;
          var commit = function(save) {
            if (done) return; done = true; renamingId = null;
            var v = nm.value.trim();
            if (save && v && v !== b.name) KanvazBoards.renameBoardById(b.id, v);
            render();
          };
          nm.addEventListener('keydown', function(e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commit(true); } else if (e.key === 'Escape') { e.preventDefault(); commit(false); } });
          nm.addEventListener('blur', function() { commit(true); });
          setTimeout(function() { nm.focus(); nm.select(); }, 0);
        } else {
          nm = el('b', 'bw-name', b.name);
        }
        var meta = el('small', '', b.cardCount + (b.cardCount === 1 ? ' card' : ' cards') + (b.active ? ', open now' : ''));
        var txt = el('span', 'bw-t'); txt.appendChild(nm); txt.appendChild(meta);
        row.appendChild(th); row.appendChild(txt);
        var go = function() { if (renamingId) return; if (b.active) { close(); return; } KanvazBoards.switchBoardById(b.id); close(); };
        row.addEventListener('click', function(e) { if (e.target.closest('.bw-act') || e.target.tagName === 'INPUT') return; go(); });
        var acts = el('span', 'bw-act');
        var rn = el('button', 'tw-btn', 'Rename'); rn.type = 'button'; rn.addEventListener('click', function() { renamingId = b.id; render(); });
        acts.appendChild(rn);
        if (r.total > 1) {
          var del = el('button', 'tw-btn tw-bad', 'Delete'); del.type = 'button';
          del.addEventListener('click', function() { KanvazBoards.deleteBoardOfId(b.id); setTimeout(render, 400); });
          acts.appendChild(del);
        }
        open.addEventListener('click', go);
        row.insertBefore(open, th);
        row.appendChild(acts);
        listEl.appendChild(row);
      })(r.shown[i]);
    }
    renderFoot(r.total);
  }

  function renderFoot(total) {
    if (!footEl) return;
    footEl.innerHTML = '';
    footEl.appendChild(el('span', 'tw-hint', total + (total === 1 ? ' board' : ' boards') + ' in this file'));
    footEl.appendChild(el('span', 'tw-sp'));
    var tp = el('button', 'tw-btn', 'Templates'); tp.type = 'button';
    tp.addEventListener('click', function() { close(); if (typeof KanvazTemplatesWindow !== 'undefined') KanvazTemplatesWindow.open(); });
    var of = el('button', 'tw-btn', 'Open file'); of.type = 'button';
    of.addEventListener('click', function() { close(); KanvazBoards.openBoard(); });
    var nb = el('button', 'tw-btn tw-go', 'New board'); nb.type = 'button';
    nb.style.color = inkFor();
    nb.addEventListener('click', function() { KanvazBoards.newBoard(false); close(); });
    footEl.appendChild(tp); footEl.appendChild(of); footEl.appendChild(nb);
  }

  function inkFor() {
    var m = String(getComputedStyle(winEl || document.body).getPropertyValue('--color-accent')).trim(), r = 157, g = 127, b = 255;
    if (/^#[0-9a-f]{6}$/i.test(m)) { r = parseInt(m.substr(1, 2), 16); g = parseInt(m.substr(3, 2), 16); b = parseInt(m.substr(5, 2), 16); }
    function ch(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
    return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#0b0b0e' : '#ffffff';
  }

  function seg() {
    var wrap = el('div', 'sw-seg'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', 'Order');
    var its = [['order', 'In order'], ['name', 'By name']];
    for (var i = 0; i < its.length; i++) {
      (function(it) {
        var b = el('button', sort === it[0] ? 'on' : '', it[1]); b.type = 'button'; b.setAttribute('aria-pressed', sort === it[0] ? 'true' : 'false');
        b.addEventListener('click', function() {
          sort = it[0];
          var bs = wrap.querySelectorAll('button');
          for (var k = 0; k < bs.length; k++) { var on = bs[k] === b; bs[k].className = on ? 'on' : ''; bs[k].setAttribute('aria-pressed', on ? 'true' : 'false'); }
          render();
        });
        wrap.appendChild(b);
      })(its[i]);
    }
    return wrap;
  }

  function onKey(e) {
    if (!winEl) return;
    if (document.querySelector('#dialog-overlay.visible')) return;   /* a question is open: Escape belongs to it */
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
  }

  function open() {
    if (winEl) { searchEl.focus(); return; }
    winEl = el('div', 'sw-win tw-win bw-win'); winEl.setAttribute('role', 'dialog'); winEl.setAttribute('aria-label', 'Boards');
    var hd = el('div', 'sw-hd'); hd.appendChild(el('h2', '', 'Boards'));
    var sf = el('div', 'sw-search');
    searchEl = document.createElement('input'); searchEl.type = 'text'; searchEl.placeholder = 'Search boards'; searchEl.setAttribute('aria-label', 'Search boards');
    searchEl.addEventListener('input', function() { query = searchEl.value.trim().toLowerCase(); render(); });
    sf.appendChild(searchEl); hd.appendChild(sf);
    var x = el('button', 'sw-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close Boards'); x.addEventListener('click', close); hd.appendChild(x);
    winEl.appendChild(hd); winEl.appendChild(el('div', 'sw-rule'));
    var bar = el('div', 'tw-bar'); bar.appendChild(seg()); winEl.appendChild(bar);
    listEl = el('div', 'bw-list'); winEl.appendChild(listEl);
    footEl = el('div', 'tw-foot'); winEl.appendChild(footEl);
    document.body.appendChild(winEl);
    document.addEventListener('keydown', onKey, true);
    render();
    searchEl.focus();
  }

  function close() {
    if (!winEl) return;
    document.removeEventListener('keydown', onKey, true);
    if (winEl.parentNode) winEl.parentNode.removeChild(winEl);
    winEl = listEl = searchEl = footEl = null; query = ''; sort = 'order'; renamingId = null;
  }

  function isOpen() { return !!winEl; }

  return { open: open, close: close, isOpen: isOpen, refresh: render };
})();
