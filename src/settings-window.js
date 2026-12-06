/* settings-window.js (9.9.2) — the Settings window.
   A rail of groups on the left, a search over every setting at the top, rows with a name and one sentence, a
   "changed" mark and a reset arrow on any row that differs from its default, and Reset all at the foot. The board
   stays visible and every change shows on it at once, so there is no Apply button. The window is not modal.
   The long lists that already had their own code (Keys, Plugins and Blender, Advanced) are shown by the old
   renderer, one block at a time, so nothing that worked before is lost. */

var KanvazSettingsWindow = (function() {

  var winEl = null, bodyEl = null, railEl = null, searchEl = null, footEl = null;
  var currentGroup = 'appearance', query = '';
  var LEGACY = { keys: 'keys', plugins: 'plugins', advanced: 'advanced' };

  function each(a, fn) { for (var i = 0; i < a.length; i++) fn(a[i], i); }
  function S() { return KanvazUI_Extended.getSettings(); }
  function DEF() { return KanvazUI_Extended.getDefaults(); }
  function set(key, val) { var p = {}; p[key] = val; KanvazUI_Extended.updateSettings(p); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function themeOptions() {
    var o = [['dark', 'Dark'], ['light', 'Light']];
    if (typeof KanvazPluginAPI !== 'undefined' && KanvazPluginAPI._getAllThemes) {
      var l = KanvazPluginAPI._getAllThemes();
      for (var i = 0; i < l.length; i++) o.push([l[i].id, l[i].name]);
    }
    return o;
  }

  /* The model. type: switch, seg (2 or 3 choices), select, slider, number, color, button. */
  function model() {
    var mac = document.body.classList.contains('platform-mac');
    var G = [
      { id: 'appearance', name: 'Appearance', rows: [
        { key: 'theme', label: 'Theme', help: 'Dark, light or a plugin theme', type: themeOptions().length > 3 ? 'select' : 'seg', options: themeOptions() },
        { key: 'cardCorners', label: 'Corner shape', help: 'The top-left corner stays square on cards', type: 'seg', options: [['soft', 'Soft'], ['round', 'Round'], ['square', 'Square']] },
        { key: 'cardShadows', label: 'Card shadows', type: 'switch' },
        { key: 'imageBorder', label: 'Image card border', help: 'The line around pictures and GIFs', type: 'seg', options: [['hairline', 'Hairline'], ['none', 'None'], ['accent', 'Accent']] },
        { key: 'hideImageChrome', label: 'Hide the title and border on picture cards', help: 'For boards that are a wall of pictures', type: 'switch' },
        { key: 'showMinimap', label: 'Minimap', type: 'switch' },
        { key: 'animationsOn', label: 'Animations', help: 'Off also follows the system Reduce motion setting', type: 'switch' },
        { key: 'previewQuality', label: 'Preview quality', help: 'For 3D models, PDFs and Adobe files. High uses more memory', type: 'seg', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] }
      ] },
      { id: 'canvas', name: 'Canvas and input', rows: [
        { key: 'dotGridVisible', label: 'Grid lines', type: 'switch' },
        { key: 'gridStyle', label: 'Grid style', type: 'select', options: [['reference', 'Reference'], ['3d', '3D, origin axes'], ['gamedev', 'Game dev, tile grid'], ['ruled', 'Ruled lines']] },
        { key: 'gridColor', label: 'Grid colour', help: 'Auto follows the theme', type: 'color' },
        { key: 'canvasBgColor', label: 'Background colour', help: 'Auto follows the theme', type: 'color' },
        { key: 'leftDragPan', label: 'Left-drag on empty canvas pans', type: 'switch' },
        { key: 'ctrlDragZoom', label: 'Ctrl and left-drag zooms', help: 'For tablets with no wheel', type: 'switch' },
        { key: 'scrollGesture', label: 'Scroll gesture', type: 'seg', options: [['auto', 'Trackpad pans'], ['zoom', 'Always zoom']] },
        { key: 'dragZoomSpeed', label: 'Drag-zoom speed', help: 'Ctrl and middle-drag', type: 'slider', min: 1, max: 8, step: 0.5 },
        { key: 'wheelZoomSpeed', label: 'Ctrl and scroll zoom speed', type: 'slider', min: 1, max: 8, step: 0.5 },
        { key: 'gridSnapEnabled', label: 'Snap to the grid', help: 'When you move or resize a card', type: 'switch' },
        { key: 'gridSnapIncrement', label: 'Snap step', type: 'seg', options: [['minor', '24 px'], ['major', '120 px']] },
        { key: 'doubleClickCreatesNote', label: 'Double-click the canvas to make a note', type: 'switch' }
      ] },
      { id: 'cards', name: 'Cards and island', rows: [
        { key: 'cropMode', label: 'When you crop a picture', type: 'seg', options: [['shrink', 'Card shrinks'], ['keep', 'Card keeps size']] },
        { label: 'Island tools', help: 'Hide tools and add your own', type: 'button', button: 'Edit', action: function() { if (typeof KanvazIsland !== 'undefined') KanvazIsland.openCustomise(); } }
      ] },
      { id: 'window', name: 'Window', rows: [
        { key: '_titleBar', label: 'Title bar', help: mac ? 'Auto-hide shows the bar when the mouse reaches the top edge. Remove is not available on macOS.' : 'Auto-hide shows the bar when the mouse reaches the top edge. Remove puts its buttons at the foot of the side rail.', type: 'seg', options: mac ? [['show', 'Show'], ['autohide', 'Auto-hide']] : [['show', 'Show'], ['autohide', 'Auto-hide'], ['remove', 'Remove']],
          get: function() { var s = S(); return s.titleBarRemoved ? 'remove' : (s.autoHideChrome ? 'autohide' : 'show'); },
          put: function(v) { var d = DEF(); set('autoHideChrome', v === 'autohide'); set('titleBarRemoved', v === 'remove'); },
          isDefault: function() { var s = S(); return !s.titleBarRemoved && !s.autoHideChrome; },
          reset: function() { set('autoHideChrome', false); set('titleBarRemoved', false); } },
        { key: 'alwaysOnTop', label: 'Always on top', help: 'Stays over ZBrush, Blender and Photoshop', type: 'switch' }
      ] },
      { id: 'files', name: 'Files and startup', rows: [
        { key: 'openOnStartup', label: 'Show Home on startup', help: 'Off opens the board you used last', type: 'switch' },
        { key: 'confirmDelete', label: 'Ask before deleting', type: 'switch' },
        { key: 'autosaveInterval', label: 'Autosave every', help: 'Seconds, 10 to 300', type: 'number', min: 10, max: 300 },
        { key: 'defaultCardW', label: 'New card width', help: 'Pixels', type: 'number', min: 80, max: 1200 },
        { key: 'smartSearchEnabled', label: 'Smart Search', help: 'On-device language matching. Off by default because it loads a 4 MB model', type: 'switch' }
      ] },
      { id: 'keys', name: 'Keys', legacy: 'keys' },
      { id: 'plugins', name: 'Plugins and Blender', legacy: 'plugins' },
      { id: 'advanced', name: 'Advanced and reset', legacy: 'advanced' }
    ];
    return G;
  }

  function valueOf(r) { return r.get ? r.get() : S()[r.key]; }
  function isDefault(r) {
    if (r.type === 'button') return true;
    if (r.isDefault) return r.isDefault();
    return same(S()[r.key], DEF()[r.key]);
  }
  function resetRow(r) { if (r.reset) r.reset(); else set(r.key, DEF()[r.key]); }
  function changedIn(g) { if (g.legacy) return 0; var n = 0; for (var i = 0; i < g.rows.length; i++) if (!isDefault(g.rows[i])) n++; return n; }
  function changedAll() { var n = 0, G = model(); for (var i = 0; i < G.length; i++) n += changedIn(G[i]); return n; }

  /* ---------- controls ---------- */
  function ctlSwitch(r) {
    var b = el('button', 'sw-switch' + (valueOf(r) ? ' on' : ''));
    b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!valueOf(r))); b.setAttribute('aria-label', r.label);
    b.onclick = function() { set(r.key, !S()[r.key]); refresh(); };
    return b;
  }
  function ctlSeg(r) {
    var w = el('div', 'sw-seg'); w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', r.label);
    var cur = valueOf(r);
    each(r.options, function(o) {
      var b = el('button', cur === o[0] ? 'on' : '', o[1]); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(cur === o[0]));
      b.onclick = function() { if (r.put) r.put(o[0]); else set(r.key, o[0]); if (r.onPick) r.onPick(o[0]); refresh(); };
      w.appendChild(b);
    });
    return w;
  }
  function ctlSelect(r) {
    var s = document.createElement('select'); s.setAttribute('aria-label', r.label);
    each(r.options, function(o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; if (valueOf(r) === o[0]) op.selected = true; s.appendChild(op); });
    s.onchange = function() { set(r.key, s.value); refresh(); };
    return s;
  }
  function ctlSlider(r) {
    var w = el('div', 'sw-slider'), tk = el('div', 'sw-tk'), n = 31, v = Number(valueOf(r)) || r.min;
    tk.setAttribute('role', 'slider'); tk.tabIndex = 0; tk.setAttribute('aria-label', r.label); tk.setAttribute('aria-valuemin', r.min); tk.setAttribute('aria-valuemax', r.max); tk.setAttribute('aria-valuenow', v);
    var ro = el('span', 'sw-val', String(v));
    function paint(val) {
      var at = Math.round((val - r.min) / (r.max - r.min) * (n - 1));
      tk.innerHTML = '';
      for (var i = 0; i < n; i++) { var t = el('i', (i % 5 === 0 ? 'm ' : '') + (i < at ? 'on ' : '') + (i === at ? 'n' : '')); tk.appendChild(t); }
      ro.textContent = String(val); tk.setAttribute('aria-valuenow', val);
    }
    function snap(val) { var st = r.step || 1; return Math.max(r.min, Math.min(r.max, Math.round(val / st) * st)); }
    function fromX(x) { var b = tk.getBoundingClientRect(); return snap(r.min + (r.max - r.min) * Math.max(0, Math.min(1, (x - b.left) / b.width))); }
    tk.addEventListener('mousedown', function(e) {
      function mv(ev) { var nv = fromX(ev.clientX); paint(nv); set(r.key, nv); }
      mv(e);
      function up() { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); refresh(); }
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    tk.addEventListener('keydown', function(e) {
      var d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!d) return; e.preventDefault(); var nv = snap(Number(S()[r.key]) + d * (r.step || 1)); set(r.key, nv); paint(nv);
    });
    paint(v); w.appendChild(tk); w.appendChild(ro);
    return w;
  }
  function ctlNumber(r) {
    var i = document.createElement('input'); i.type = 'number'; i.min = r.min; i.max = r.max; i.value = valueOf(r); i.setAttribute('aria-label', r.label);
    i.oninput = function() { var v = parseInt(i.value, 10); if (!isNaN(v)) set(r.key, Math.max(r.min, Math.min(r.max, v))); };
    i.onchange = function() { refresh(); };
    return i;
  }
  function ctlColor(r) {
    var w = el('div', 'sw-color'), v = S()[r.key], isHex = typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
    var c = document.createElement('input'); c.type = 'color'; c.value = isHex ? v : '#7c7c90'; c.setAttribute('aria-label', r.label);
    c.addEventListener('change', function() { set(r.key, c.value); refresh(); });
    var a = el('button', 'sw-auto' + (isHex ? '' : ' on'), 'Auto'); a.type = 'button'; a.setAttribute('aria-pressed', String(!isHex));
    a.onclick = function() { set(r.key, ''); refresh(); };
    w.appendChild(c); w.appendChild(a);
    return w;
  }
  function ctlButton(r) { var b = el('button', 'sw-btn', r.button || 'Run'); b.type = 'button'; b.onclick = function() { r.action(); }; return b; }

  function control(r) {
    switch (r.type) {
      case 'switch': return ctlSwitch(r);
      case 'seg': return ctlSeg(r);
      case 'select': return ctlSelect(r);
      case 'slider': return ctlSlider(r);
      case 'number': return ctlNumber(r);
      case 'color': return ctlColor(r);
      default: return ctlButton(r);
    }
  }

  function highlight(node, text, q) {
    var i = q ? text.toLowerCase().indexOf(q) : -1;
    if (i < 0) { node.textContent = text; return; }
    node.appendChild(document.createTextNode(text.slice(0, i)));
    var m = el('mark', '', text.slice(i, i + q.length)); node.appendChild(m);
    node.appendChild(document.createTextNode(text.slice(i + q.length)));
  }

  function buildRow(r, q) {
    var row = el('div', 'sw-row'), t = el('div', 'sw-t'), nm = el('div', 'sw-n');
    highlight(nm, r.label, q); t.appendChild(nm);
    if (r.help) t.appendChild(el('div', 'sw-h', r.help));
    row.appendChild(t);
    var ch = !isDefault(r);
    if (ch) {
      var tag = el('span', 'sw-chg', 'changed'); row.appendChild(tag);
      var rs = el('button', 'sw-rs', '↺'); rs.type = 'button'; rs.title = 'Back to the default'; rs.setAttribute('aria-label', 'Reset ' + r.label + ' to the default');
      rs.onclick = function() { resetRow(r); refresh(); };
      row.appendChild(rs);
    }
    row.appendChild(control(r));
    return row;
  }

  /* ---------- window ---------- */
  function renderRail(G) {
    railEl.innerHTML = '';
    each(G, function(g) {
      var n = changedIn(g);
      var b = el('button', 'sw-rb' + (g.id === currentGroup && !query ? ' on' : '')); b.type = 'button';
      b.appendChild(el('span', '', g.name));
      if (n) b.appendChild(el('span', 'sw-cnt', String(n)));
      b.onclick = function() { currentGroup = g.id; query = ''; searchEl.value = ''; refresh(); };
      railEl.appendChild(b);
    });
  }

  function renderBody(G) {
    bodyEl.innerHTML = '';
    if (query) {
      var found = 0;
      each(G, function(g) {
        if (g.legacy) return;
        var hits = g.rows.filter(function(r) { return (r.label + ' ' + (r.help || '')).toLowerCase().indexOf(query) !== -1; });
        if (!hits.length) return;
        bodyEl.appendChild(el('div', 'sw-sec', g.name));
        each(hits, function(r) { bodyEl.appendChild(buildRow(r, query)); found++; });
      });
      if (!found) bodyEl.appendChild(el('div', 'sw-empty', 'No setting matches. Keys, plugins and the advanced tools are in their own groups on the left.'));
      return;
    }
    var g = G.filter(function(x) { return x.id === currentGroup; })[0] || G[0];
    bodyEl.appendChild(el('div', 'sw-title', g.name));
    if (g.legacy) {
      var host = el('div', 'sw-legacy'); bodyEl.appendChild(host);
      KanvazUI_Extended.renderSettingsInto(host, { only: LEGACY[g.legacy] });
    } else {
      each(g.rows, function(r) { bodyEl.appendChild(buildRow(r, '')); });
    }
  }

  function renderFoot() {
    footEl.innerHTML = '';
    var n = changedAll();
    footEl.appendChild(el('span', 'sw-saved', 'Changes save as you make them.'));
    footEl.appendChild(el('span', 'sw-sp'));
    footEl.appendChild(el('span', 'sw-count', n + ' changed from the default'));
    var rb = el('button', 'sw-btn', 'Reset all'); rb.type = 'button'; rb.disabled = n === 0;
    rb.onclick = function() {
      var G = model(), i, j;
      for (i = 0; i < G.length; i++) if (!G[i].legacy) for (j = 0; j < G[i].rows.length; j++) if (!isDefault(G[i].rows[j])) resetRow(G[i].rows[j]);
      refresh();
    };
    footEl.appendChild(rb);
  }

  function refresh() {
    if (!winEl) return;
    var G = model(), keep = bodyEl.scrollTop;
    renderRail(G); renderBody(G); renderFoot();
    bodyEl.scrollTop = keep;
  }

  function onKey(e) { if (e.key === 'Escape' && winEl && !e.defaultPrevented) { e.stopPropagation(); close(); } }

  function open(group) {
    if (winEl) { if (group) { currentGroup = group; query = ''; searchEl.value = ''; refresh(); } searchEl.focus(); return; }
    if (group) currentGroup = group;
    winEl = el('div', 'sw-win'); winEl.setAttribute('role', 'dialog'); winEl.setAttribute('aria-label', 'Settings');
    var hd = el('div', 'sw-hd');
    hd.appendChild(el('h2', '', 'Settings'));
    var sf = el('div', 'sw-search');
    searchEl = document.createElement('input'); searchEl.type = 'text'; searchEl.placeholder = 'Search every setting'; searchEl.setAttribute('aria-label', 'Search every setting');
    searchEl.addEventListener('input', function() { query = searchEl.value.trim().toLowerCase(); refresh(); });
    sf.appendChild(searchEl); hd.appendChild(sf);
    var x = el('button', 'sw-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close Settings'); x.onclick = close; hd.appendChild(x);
    winEl.appendChild(hd); winEl.appendChild(el('div', 'sw-rule'));
    var mid = el('div', 'sw-mid'); railEl = el('div', 'sw-rail'); bodyEl = el('div', 'sw-body');
    mid.appendChild(railEl); mid.appendChild(bodyEl); winEl.appendChild(mid);
    footEl = el('div', 'sw-ft'); winEl.appendChild(footEl);
    document.body.appendChild(winEl);
    document.addEventListener('keydown', onKey, true);
    refresh();
    var rb = document.getElementById('rail-settings'); if (rb) rb.classList.add('active');
    searchEl.focus();
  }

  function close() {
    if (!winEl) return;
    document.removeEventListener('keydown', onKey, true);
    if (winEl.parentNode) winEl.parentNode.removeChild(winEl);
    winEl = bodyEl = railEl = searchEl = footEl = null; query = '';
    var rb = document.getElementById('rail-settings'); if (rb) rb.classList.remove('active');
    if (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.closeSettingsSection) KanvazUI_Extended.closeSettingsSection();
  }

  /* Opens the window with the search box filled in. Used by the Command Palette entries "Settings: <name>". If the
     whole name finds nothing (the wording changed), it tries fewer words until something matches. */
  function openSearch(label) {
    open();
    var words = String(label || '').toLowerCase().replace(/[()]/g, ' ').split(/\s+/).filter(function(w) { return w; });
    for (var n = Math.min(words.length, 4); n >= 1; n--) {
      query = words.slice(0, n).join(' ');
      searchEl.value = query;
      refresh();
      if (bodyEl.querySelector('.sw-row')) return;
    }
    query = ''; searchEl.value = ''; refresh();
  }

  function toggle(group) { if (winEl) close(); else open(group); }
  function isOpen() { return !!winEl; }

  return { open: open, openSearch: openSearch, close: close, toggle: toggle, isOpen: isOpen, refresh: refresh };
})();
