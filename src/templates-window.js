/* templates-window.js (9.9.16): the Templates page. A window of its own, like Settings and Plugins, instead of a list squeezed
   into the side panel. Search, All / Yours / Starter, a grid of real boards drawn from each template's own card positions,
   a details strip with the audience, level and time from the manifest, Use, Delete (your own only) and Save current board.
   Nothing here is made up: names, counts and pictures come from the template files. ES5. */

var KanvazTemplatesWindow = (function() {

  var winEl = null, gridEl = null, footEl = null, searchEl = null, saveEl = null;
  var all = [], filter = 'all', query = '', picked = null, busy = false;
  var shapes = {};   /* id -> { cards: n, rects: [...] } once loaded */

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* Text on the accent colour: whichever of near-black and white reads better, so it passes in every theme. */
  function inkFor(accent) {
    var m = String(accent).trim(), r = 157, g = 127, b = 255;
    if (/^#[0-9a-f]{6}$/i.test(m)) { r = parseInt(m.substr(1, 2), 16); g = parseInt(m.substr(3, 2), 16); b = parseInt(m.substr(5, 2), 16); }
    else if (/^#[0-9a-f]{3}$/i.test(m)) { r = parseInt(m[1] + m[1], 16); g = parseInt(m[2] + m[2], 16); b = parseInt(m[3] + m[3], 16); }
    else { var n = m.match(/[\d.]+/g); if (n && n.length >= 3) { r = +n[0]; g = +n[1]; b = +n[2]; } }
    function ch(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
    return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#0b0b0e' : '#ffffff';
  }

  function toast(msg, kind) { if (typeof KanvazUI !== 'undefined' && KanvazUI.toast) KanvazUI.toast(msg, kind); }

  /* A small picture of the real board: one rectangle per card at its own position, frames drawn as outlines. */
  function drawShape(sh) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'tw-svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    if (!sh || !sh.rects.length) return svg;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i, r;
    for (i = 0; i < sh.rects.length; i++) { r = sh.rects[i]; x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
    var pad = Math.max(x1 - x0, y1 - y0) * 0.04 + 4;
    svg.setAttribute('viewBox', (x0 - pad) + ' ' + (y0 - pad) + ' ' + (x1 - x0 + pad * 2) + ' ' + (y1 - y0 + pad * 2));
    var sw = Math.max(x1 - x0, y1 - y0) / 140;
    for (i = 0; i < sh.rects.length; i++) {
      r = sh.rects[i];
      var re = document.createElementNS(NS, 'rect');
      re.setAttribute('x', r.x); re.setAttribute('y', r.y); re.setAttribute('width', r.w); re.setAttribute('height', r.h);
      re.setAttribute('class', r.frame ? 'tw-r tw-f' : 'tw-r');
      re.setAttribute('stroke-width', sw);
      svg.appendChild(re);
    }
    return svg;
  }

  function loadShape(entry, done) {
    if (shapes[entry.id]) { done(shapes[entry.id]); return; }
    KanvazBridge.loadTemplate(entry.id).then(function(res) {
      var rects = [], cards = (res && res.ok && res.cards) || [];
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (typeof c.x !== 'number' || typeof c.y !== 'number' || !(c.w > 0) || !(c.h > 0)) continue;
        rects.push({ x: c.x, y: c.y, w: c.w, h: c.h, frame: !!c.frame });
      }
      shapes[entry.id] = { cards: cards.length, rects: rects };
      done(shapes[entry.id]);
    }).catch(function() { shapes[entry.id] = { cards: 0, rects: [] }; done(shapes[entry.id]); });
  }

  function shown() {
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var t = all[i];
      if (filter === 'mine' && t.source !== 'user') continue;
      if (filter === 'starter' && t.source === 'user') continue;
      if (query) {
        var hay = (t.name + ' ' + (t.description || '') + ' ' + (t.audience || '')).toLowerCase();
        var words = query.split(/\s+/), ok = true;
        for (var w = 0; w < words.length; w++) if (words[w] && hay.indexOf(words[w]) === -1) { ok = false; break; }
        if (!ok) continue;
      }
      out.push(t);
    }
    return out;
  }

  function renderGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = '';
    var list = shown();
    if (!list.length) {
      gridEl.appendChild(el('div', 'tw-empty', (filter === 'mine' && !query) ? 'You have no templates yet. Save the board you are on with the button above.' : all.length ? 'No template matches that. Try one word, like film, game or poster.' : 'There are no templates yet. Save a board as one with the button above.'));
      renderFoot();
      return;
    }
    for (var i = 0; i < list.length; i++) {
      (function(t) {
        var b = el('button', 'tw-card' + (picked && picked.id === t.id ? ' on' : '')); b.type = 'button';
        b.setAttribute('data-id', t.id);
        b.setAttribute('aria-pressed', picked && picked.id === t.id ? 'true' : 'false');
        var th = el('span', 'tw-th'); b.appendChild(th);
        var nm = el('span', 'tw-nm'); nm.appendChild(el('b', '', t.name));
        if (t.source === 'user') nm.appendChild(el('em', 'tw-own', 'Yours'));
        b.appendChild(nm);
        var cnt = el('small', 'tw-ct', ' ');
        b.appendChild(cnt);
        loadShape(t, function(sh) {
          th.appendChild(drawShape(sh));
          cnt.textContent = sh.cards + (sh.cards === 1 ? ' card' : ' cards');
        });
        b.addEventListener('click', function() { picked = t; renderGrid(); });
        b.addEventListener('dblclick', function() { use(t); });
        gridEl.appendChild(b);
      })(list[i]);
    }
    renderFoot();
  }

  function renderFoot() {
    if (!footEl) return;
    footEl.innerHTML = '';
    var info = el('div', 'tw-info');
    if (picked) {
      info.appendChild(el('b', '', picked.name));
      var line = [];
      if (picked.audience) line.push('For ' + picked.audience);
      if (picked.level) line.push(picked.level);
      if (picked.time) line.push(picked.time);
      info.appendChild(el('span', '', line.join('  ·  ') || (picked.description || '')));
      if (picked.gets) info.appendChild(el('span', 'tw-gets', picked.gets));
    } else {
      info.appendChild(el('span', 'tw-hint', 'Pick a template to see what it gives you. Double-click to use it.'));
    }
    footEl.appendChild(info);
    var act = el('div', 'tw-act');
    if (picked && picked.source === 'user') {
      var del = el('button', 'tw-btn tw-bad', 'Delete'); del.type = 'button';
      del.addEventListener('click', function() { removeTemplate(picked); });
      act.appendChild(del);
    }
    var go = el('button', 'tw-btn tw-go', busy ? 'Loading' : 'Use template'); go.type = 'button'; go.disabled = !picked || busy;
    go.style.color = inkFor(getComputedStyle(winEl || document.body).getPropertyValue('--color-accent'));
    go.addEventListener('click', function() { if (picked) use(picked); });
    act.appendChild(go);
    footEl.appendChild(act);
  }

  function use(t) {
    if (busy || typeof KanvazBoards === 'undefined' || !KanvazBoards.useTemplate) return;
    busy = true; renderFoot();
    KanvazBoards.useTemplate(t, function() { busy = false; close(); }, function() { busy = false; renderFoot(); });
  }

  function removeTemplate(t) {
    KanvazBridge.deleteTemplate(t.id).then(function(res) {
      if (!res || !res.ok) { toast((res && res.error) || 'Could not delete the template', 'error'); return; }
      toast('Deleted "' + t.name + '"');
      delete shapes[t.id]; picked = null; reload();
    }).catch(function(e) { toast('Could not delete the template: ' + e.message, 'error'); });
  }

  /* Save the board you are on as a template: a small name row opens in the window, no pop-up. */
  function openSave() {
    if (!saveEl || saveEl.firstChild) return;
    var name = document.createElement('input'); name.type = 'text'; name.placeholder = 'Template name'; name.setAttribute('aria-label', 'Template name'); name.maxLength = 60;
    var desc = document.createElement('input'); desc.type = 'text'; desc.placeholder = 'What it is for (optional)'; desc.setAttribute('aria-label', 'Template description'); desc.maxLength = 140;
    var ok = el('button', 'tw-btn tw-go', 'Save'); ok.type = 'button';
    var no = el('button', 'tw-btn', 'Cancel'); no.type = 'button';
    function shut() { saveEl.innerHTML = ''; saveEl.classList.remove('open'); }
    no.addEventListener('click', shut);
    ok.addEventListener('click', function() {
      var n = name.value.trim();
      if (!n) { name.focus(); return; }
      var cards = (typeof KanvazCards !== 'undefined') ? KanvazCards.serialise() : [];
      if (!cards.length) { toast('Nothing on this board to save as a template', 'error'); return; }
      var cons = (typeof KanvazConnections !== 'undefined') ? KanvazConnections.serialise() : [];
      ok.disabled = true;
      KanvazBridge.saveTemplate(n, desc.value, cards, cons).then(function(res) {
        if (!res || !res.ok) { ok.disabled = false; toast((res && res.error) || 'Could not save the template', 'error'); return; }
        toast('Saved "' + n + '" as a template'); shut(); reload();
      }).catch(function(e) { ok.disabled = false; toast('Could not save the template: ' + e.message, 'error'); });
    });
    name.addEventListener('keydown', function(e) { if (e.key === 'Enter') ok.click(); });
    desc.addEventListener('keydown', function(e) { if (e.key === 'Enter') ok.click(); });
    saveEl.classList.add('open');
    saveEl.appendChild(name); saveEl.appendChild(desc); saveEl.appendChild(ok); saveEl.appendChild(no);
    name.focus();
  }

  function reload() {
    KanvazBridge.listTemplates().then(function(res) {
      if (!winEl) return;
      if (!res || !res.ok) { gridEl.innerHTML = ''; gridEl.appendChild(el('div', 'tw-empty', 'Could not load templates' + (res && res.error ? ': ' + res.error : '.'))); return; }
      all = res.templates || [];
      if (picked) { var keep = null; for (var i = 0; i < all.length; i++) if (all[i].id === picked.id) keep = all[i]; picked = keep; }
      renderGrid();
    }).catch(function(e) { if (gridEl) { gridEl.innerHTML = ''; gridEl.appendChild(el('div', 'tw-empty', 'Could not load templates: ' + e.message)); } });
  }

  function seg() {
    var wrap = el('div', 'sw-seg'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', 'Show');
    var items = [['all', 'All'], ['mine', 'Yours'], ['starter', 'Starter']];
    for (var i = 0; i < items.length; i++) {
      (function(it) {
        var b = el('button', filter === it[0] ? 'on' : '', it[1]); b.type = 'button'; b.setAttribute('aria-pressed', filter === it[0] ? 'true' : 'false');
        b.addEventListener('click', function() {
          filter = it[0];
          var bs = wrap.querySelectorAll('button');
          for (var k = 0; k < bs.length; k++) { var on = bs[k] === b; bs[k].className = on ? 'on' : ''; bs[k].setAttribute('aria-pressed', on ? 'true' : 'false'); }
          renderGrid();
        });
        wrap.appendChild(b);
      })(items[i]);
    }
    return wrap;
  }

  function onKey(e) {
    if (!winEl) return;
    if (document.querySelector('#dialog-overlay.visible')) return;   /* a question is open: Escape belongs to it */
    if (e.key === 'Escape') {
      if (saveEl && saveEl.firstChild) { saveEl.innerHTML = ''; saveEl.classList.remove('open'); e.stopPropagation(); e.preventDefault(); return; }
      e.stopPropagation(); e.preventDefault(); close();
    }
  }

  function open() {
    if (winEl) { searchEl.focus(); return; }
    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.listTemplates) { toast('Templates are not available in this build', 'error'); return; }
    winEl = el('div', 'sw-win tw-win'); winEl.setAttribute('role', 'dialog'); winEl.setAttribute('aria-label', 'Templates');
    var hd = el('div', 'sw-hd'); hd.appendChild(el('h2', '', 'Templates'));
    var sf = el('div', 'sw-search');
    searchEl = document.createElement('input'); searchEl.type = 'text'; searchEl.placeholder = 'Search templates'; searchEl.setAttribute('aria-label', 'Search templates');
    searchEl.addEventListener('input', function() { query = searchEl.value.trim().toLowerCase(); renderGrid(); });
    sf.appendChild(searchEl); hd.appendChild(sf);
    var x = el('button', 'sw-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close Templates'); x.addEventListener('click', close); hd.appendChild(x);
    winEl.appendChild(hd); winEl.appendChild(el('div', 'sw-rule'));
    var bar = el('div', 'tw-bar'); bar.appendChild(seg());
    var sp = el('span', 'tw-sp'); bar.appendChild(sp);
    var sv = el('button', 'tw-btn', 'Save this board as a template'); sv.type = 'button'; sv.addEventListener('click', openSave); bar.appendChild(sv);
    winEl.appendChild(bar);
    saveEl = el('div', 'tw-save'); winEl.appendChild(saveEl);
    gridEl = el('div', 'tw-grid'); winEl.appendChild(gridEl);
    footEl = el('div', 'tw-foot'); winEl.appendChild(footEl);
    document.body.appendChild(winEl);
    document.addEventListener('keydown', onKey, true);
    gridEl.appendChild(el('div', 'tw-empty', 'Loading'));
    renderFoot();
    reload();
    searchEl.focus();
  }

  function close() {
    if (!winEl) return;
    document.removeEventListener('keydown', onKey, true);
    if (winEl.parentNode) winEl.parentNode.removeChild(winEl);
    winEl = gridEl = footEl = searchEl = saveEl = null; query = ''; filter = 'all'; picked = null; busy = false;
  }

  function isOpen() { return !!winEl; }

  return { open: open, close: close, isOpen: isOpen, drawShape: drawShape };
})();
