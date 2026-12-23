/* settings-window.js (9.9.2) — the Settings window.
   A rail of groups on the left, each group split into quiet sections. A search at the top finds a setting by its name,
   its help, or a word people use for it. Every row shows a "changed" mark and a reset arrow when it differs from the
   default. The board stays visible and every change shows on it while you drag or type, so there is no Apply button.
   The window is not modal. What to show lives in settings-model.js; the long lists that already had their own code
   (Keys, Plugins and Blender, Advanced) are shown by the old renderer, one block at a time. */

var KanvazSettingsWindow = (function() {

  var M = KanvazSettingsModel;
  var winEl = null, bodyEl = null, railEl = null, searchEl = null, footEl = null;
  var currentGroup = 'appearance', query = '';
  var APPEARANCE_KEYS = ['accentColor', 'density', 'textSize', 'uiFont', 'cardFont', 'monoFont', 'customFonts', 'panelBg', 'highContrast'];

  function each(a, fn) { for (var i = 0; i < a.length; i++) fn(a[i], i); }
  function S() { return KanvazUI_Extended.getSettings(); }
  function DEF() { return KanvazUI_Extended.getDefaults(); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function groups() {
    var themes = [['dark', 'Dark'], ['light', 'Light']];
    if (typeof KanvazPluginAPI !== 'undefined' && KanvazPluginAPI._getAllThemes) {
      var l = KanvazPluginAPI._getAllThemes();
      for (var i = 0; i < l.length; i++) themes.push([l[i].id, l[i].name]);
    }
    return M.build({ mac: document.documentElement.classList.contains('platform-mac'), themes: themes });
  }

  /* ---------- reading and writing a setting, live ---------- */
  function valueOf(r) {
    if (r.key === '_titleBar') { var s = S(); return s.titleBarRemoved ? 'remove' : (s.autoHideChrome ? 'autohide' : 'show'); }
    return M.getPath(S(), r.key);
  }
  function defaultOf(r) {
    if (r.key === '_titleBar') return 'show';
    return M.getPath(DEF(), r.key);
  }
  function commitTop(top, val, fast) {
    var s = S();
    if (fast && APPEARANCE_KEYS.indexOf(top) !== -1 && typeof KanvazAppearance !== 'undefined') {
      /* Dragging: apply the look at once and write the file a moment later. */
      s[top] = val;
      KanvazAppearance.apply(s);
      if (KanvazUI_Extended.schedulePersist) KanvazUI_Extended.schedulePersist(); else KanvazUI_Extended.saveSettings();
      return;
    }
    var p = {}; p[top] = val; KanvazUI_Extended.updateSettings(p);
  }
  function write(r, val, fast) {
    if (r.key === '_titleBar') {
      KanvazUI_Extended.updateSettings({ autoHideChrome: val === 'autohide', titleBarRemoved: val === 'remove' });
      return;
    }
    var parts = String(r.key).split('.');
    if (parts.length === 1) { commitTop(parts[0], val, fast); return; }
    var copy = JSON.parse(JSON.stringify(S()[parts[0]] || DEF()[parts[0]] || {}));
    copy[parts[1]] = val;
    commitTop(parts[0], copy, fast);
  }
  function isDefault(r) {
    if (!r.key) return true;
    if (r.key === '_titleBar') { var s = S(); return !s.titleBarRemoved && !s.autoHideChrome; }
    return same(valueOf(r), defaultOf(r));
  }
  function resetRow(r) {
    if (r.key === '_titleBar') { KanvazUI_Extended.updateSettings({ autoHideChrome: false, titleBarRemoved: false }); return; }
    if (r.type === 'fonts') return;
    if (r.key === 'penTabletMode' && typeof KanvazPenTouch !== 'undefined') { KanvazPenTouch.applyMode(!!defaultOf(r)); return; }
    write(r, defaultOf(r), false);
  }
  function visible(r) {
    if (!r.showIf) return true;
    var v = M.getPath(S(), r.showIf);
    return !!v && v !== 'none';
  }
  function changedIn(g) {
    var n = 0;
    each(M.flat([g]), function(it) { if (it.row.key && it.row.type !== 'fonts' && !isDefault(it.row)) n++; });
    return n;
  }
  function changedAll() { var n = 0; each(groups(), function(g) { n += changedIn(g); }); return n; }

  /* ---------- controls ---------- */
  function ctlSwitch(r) {
    var on = !!valueOf(r);
    var b = el('button', 'sw-switch' + (on ? ' on' : '')); b.type = 'button';
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-label', r.label);
    b.onclick = function() {
      if (r.key === 'penTabletMode' && typeof KanvazPenTouch !== 'undefined') KanvazPenTouch.applyMode(!valueOf(r)); else write(r, !valueOf(r), false);
      refresh();
    };
    return b;
  }
  function ctlSeg(r) {
    var w = el('div', 'sw-seg'); w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', r.label);
    var cur = valueOf(r);
    each(r.options, function(o) {
      var b = el('button', cur === o[0] ? 'on' : '', o[1]); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(cur === o[0]));
      b.onclick = function() { write(r, o[0], false); refresh(); };
      w.appendChild(b);
    });
    return w;
  }
  /* Issue 66: press the gesture you want (a key, a combo, a mouse button, or a key held with a button) instead of picking from a list.
     A clash with another gesture is asked about once: replace it, keep both, or cancel. */
  var BINDING_NAMES = { mousePan: 'Pan', mouseZoom: 'Zoom drag', mouseSelect: 'Box-select' };
  function ctlBinding(r) {
    var B = KanvazMouseBinding, wrap = el('div', 'sw-bind');
    var cur = valueOf(r);
    var slot = el('button', 'sw-bslot', B.describe(cur) || 'Off'); slot.type = 'button'; slot.setAttribute('aria-label', r.label + ': ' + (B.describe(cur) || 'Off') + '. Press to change.');
    var off = el('button', 'sw-bmini', 'Off'); off.type = 'button'; off.setAttribute('aria-label', 'Turn ' + r.label + ' off');
    var note = el('div', 'sw-bnote'); note.hidden = true;
    var held = {}, listening = false, eatClick = false, onKeyDown = null, onKeyUp = null, onMouse = null;
    function others() { var o = {}; for (var k in BINDING_NAMES) if (k !== r.key) o[k] = valueOf({ key: k }); return o; }
    function stop() {
      listening = false; slot.classList.remove('cap');
      if (onKeyDown) { window.removeEventListener('keydown', onKeyDown, true); window.removeEventListener('keyup', onKeyUp, true); slot.removeEventListener('mousedown', onMouse, true); }
      onKeyDown = onKeyUp = onMouse = null; held = {};
    }
    function apply(text, offKey) {
      if (offKey) write({ key: offKey }, 'off', false);
      write(r, text, false); refresh();
    }
    function chosen(text) {
      stop();
      var hits = B.clashes(text, others(), r.key);
      if (!hits.length) { apply(text); return; }
      var other = hits[0];
      slot.textContent = B.describe(text);
      note.hidden = false; note.textContent = B.describe(text) + ' already runs ' + BINDING_NAMES[other] + '. Replace it, or keep both?';
      var rep = el('button', 'sw-bmini', 'Replace'); rep.type = 'button'; rep.onclick = function() { apply(text, other); };
      var both = el('button', 'sw-bmini', 'Keep both'); both.type = 'button'; both.onclick = function() { apply(text); };
      var no = el('button', 'sw-bmini', 'Cancel'); no.type = 'button'; no.onclick = function() { note.hidden = true; refresh(); };
      note.appendChild(rep); note.appendChild(both); note.appendChild(no);
    }
    function start() {
      if (listening) return;
      listening = true; note.hidden = true; note.textContent = ''; slot.classList.add('cap'); slot.textContent = 'Press a key, a combo or a mouse button';
      onKeyDown = function(e) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.key === 'Escape') { stop(); refresh(); return; }
        if (e.code) held[e.code] = true;
        var t = B.fromKeyEvent(e);
        if (t) chosen(t);
      };
      onKeyUp = function(e) { e.preventDefault(); e.stopImmediatePropagation(); if (e.code) delete held[e.code]; };
      onMouse = function(e) {
        e.preventDefault(); e.stopPropagation();
        var t = B.fromMouseEvent(e, held);
        /* The click that follows this press must not start listening again. Other buttons send no click. */
        if (e.button === 0) { eatClick = true; setTimeout(function() { eatClick = false; }, 600); }
        /* A plain left press would take over every click on the board, so it is not a gesture. */
        if (t === 'left') { slot.textContent = 'Add a key, or use another button'; return; }
        if (t) chosen(t);
      };
      window.addEventListener('keydown', onKeyDown, true); window.addEventListener('keyup', onKeyUp, true);
      slot.addEventListener('mousedown', onMouse, true);
      slot.addEventListener('contextmenu', function(e) { if (listening) e.preventDefault(); });
    }
    /* The first press that opens the capture is the click itself, so it is not taken as a binding. */
    slot.addEventListener('click', function() { if (eatClick) { eatClick = false; return; } start(); });
    slot.addEventListener('blur', function() { if (listening) { stop(); refresh(); } });
    off.onclick = function() { stop(); apply('off'); };
    wrap.appendChild(slot); wrap.appendChild(off); wrap.appendChild(note);
    return wrap;
  }
  function ctlSelect(r) {
    var s = document.createElement('select'); s.setAttribute('aria-label', r.label);
    each(r.options, function(o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; if (valueOf(r) === o[0]) op.selected = true; s.appendChild(op); });
    s.onchange = function() { write(r, s.value, false); refresh(); };
    return s;
  }

  /* The slider: a ruler with a tick at every step, long ticks on the marked values, a filled line up to the
     knob, and the value in a small mono box. Drag it, click it, or use the arrow, Home, End and Page keys. */
  function ctlSlider(r) {
    var w = el('div', 'sw-slider'), track = el('div', 'sw-track'), ruler = el('div', 'sw-ruler'), fill = el('i', 'sw-fill'), knob = el('i', 'sw-knob');
    var steps = Math.round((r.max - r.min) / (r.step || 1)), shown = Math.min(steps, 40), marks = r.marks || [r.min, r.max];
    var v = Number(valueOf(r)); if (!isFinite(v)) v = r.min;
    track.tabIndex = 0; track.setAttribute('role', 'slider'); track.setAttribute('aria-label', r.label);
    track.setAttribute('aria-valuemin', r.min); track.setAttribute('aria-valuemax', r.max);
    var pill = el('span', 'sw-pill');
    function fmt(x) { return x + (r.unit || ''); }
    function pos(x) { return (x - r.min) / (r.max - r.min); }
    var i, t;
    for (i = 0; i <= shown; i++) { t = el('i', 'sw-tick' + (i % 5 === 0 ? ' m' : '')); t.style.left = (i / shown * 100) + '%'; ruler.appendChild(t); }
    for (i = 0; i < marks.length; i++) {
      t = el('i', 'sw-tick big'); t.style.left = (pos(marks[i]) * 100) + '%'; ruler.appendChild(t);
      var lb = el('span', 'sw-mark', fmt(marks[i])); lb.style.left = (pos(marks[i]) * 100) + '%'; ruler.appendChild(lb);
    }
    track.appendChild(ruler); track.appendChild(fill); track.appendChild(knob);
    function paint(x) {
      fill.style.width = (pos(x) * 100) + '%'; knob.style.left = (pos(x) * 100) + '%';
      pill.textContent = fmt(x); track.setAttribute('aria-valuenow', x); track.setAttribute('aria-valuetext', fmt(x));
    }
    function snap(x) { var st = r.step || 1; var n = Math.max(r.min, Math.min(r.max, Math.round((x - r.min) / st) * st + r.min)); return Math.round(n * 1000) / 1000; }
    function fromX(cx) { var b = track.getBoundingClientRect(); return snap(r.min + (r.max - r.min) * Math.max(0, Math.min(1, (cx - b.left) / (b.width || 1)))); }
    function put(x, fast) { paint(x); write(r, x, fast); }
    track.addEventListener('mousedown', function(e) {
      if (e.button !== 0) return;
      e.preventDefault(); track.focus();
      put(fromX(e.clientX), true);
      function mv(ev) { put(fromX(ev.clientX), true); }
      function up() { document.removeEventListener('mousemove', mv, true); document.removeEventListener('mouseup', up, true); write(r, valueOf(r), false); refresh(); }
      document.addEventListener('mousemove', mv, true); document.addEventListener('mouseup', up, true);
    });
    track.addEventListener('keydown', function(e) {
      var cur = Number(valueOf(r)), st = r.step || 1, nv = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nv = cur + st;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nv = cur - st;
      else if (e.key === 'PageUp') nv = cur + st * 5;
      else if (e.key === 'PageDown') nv = cur - st * 5;
      else if (e.key === 'Home') nv = r.min; else if (e.key === 'End') nv = r.max;
      if (nv === null) return;
      e.preventDefault(); put(snap(nv), true);
    });
    track.addEventListener('keyup', function() { write(r, valueOf(r), false); });
    paint(v);
    w.appendChild(track); w.appendChild(pill);
    return w;
  }

  function ctlNumber(r) {
    var i = document.createElement('input'); i.type = 'number'; i.min = r.min; i.max = r.max; i.value = valueOf(r); i.setAttribute('aria-label', r.label);
    i.oninput = function() { var v = parseInt(i.value, 10); if (!isNaN(v)) write(r, Math.max(r.min, Math.min(r.max, v)), false); };
    i.onchange = function() { refresh(); };
    return i;
  }
  function ctlColor(r) {
    var w = el('div', 'sw-color'), v = valueOf(r), isHex = typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
    var c = document.createElement('input'); c.type = 'color'; c.value = isHex ? v : '#7c7c90'; c.setAttribute('aria-label', r.label);
    c.addEventListener('change', function() { write(r, c.value, false); refresh(); });
    var a = el('button', 'sw-auto' + (isHex ? '' : ' on'), 'Auto'); a.type = 'button'; a.setAttribute('aria-pressed', String(!isHex));
    a.onclick = function() { write(r, '', false); refresh(); };
    w.appendChild(c); w.appendChild(a);
    return w;
  }
  function ctlAccent(r) {
    var w = el('div', 'sw-accent'), v = String(valueOf(r) || '').toLowerCase();
    var a = el('button', 'sw-auto' + (v ? '' : ' on'), 'Auto'); a.type = 'button'; a.setAttribute('aria-pressed', String(!v)); a.title = 'Follow the theme';
    a.onclick = function() { write(r, '', false); refresh(); };
    w.appendChild(a);
    each(r.swatches, function(hex) {
      var b = el('button', 'sw-dot' + (v === hex ? ' on' : '')); b.type = 'button'; b.style.background = hex; b.setAttribute('aria-label', 'Accent ' + hex); b.setAttribute('aria-pressed', String(v === hex));
      b.onclick = function() { write(r, hex, false); refresh(); };
      w.appendChild(b);
    });
    var c = document.createElement('input'); c.type = 'color'; c.value = /^#[0-9a-f]{6}$/.test(v) ? v : '#9d7fff'; c.setAttribute('aria-label', 'Pick another accent colour');
    c.addEventListener('input', function() { write(r, c.value, true); });
    c.addEventListener('change', function() { write(r, c.value, false); refresh(); });
    w.appendChild(c);
    return w;
  }
  function ctlFont(r) {
    var s = document.createElement('select'); s.setAttribute('aria-label', r.label);
    var cur = valueOf(r) || '';
    function fill(list) {
      s.innerHTML = '';
      var seen = {};
      function add(v, label) { if (seen[v]) return; seen[v] = 1; var op = document.createElement('option'); op.value = v; op.textContent = label; if (v === cur) op.selected = true; s.appendChild(op); }
      add('', 'Default');
      each(S().customFonts || [], function(f) { add(f.family, f.family + ' (yours)'); });
      if (cur) add(cur, cur);
      each(list || [], function(f) { add(f, f); });
    }
    fill([]);
    if (typeof KanvazAppearance !== 'undefined') KanvazAppearance.listFonts().then(function(l) { fill(l); });
    s.onchange = function() { write(r, s.value, false); refresh(); };
    return s;
  }
  function ctlFonts() {
    var w = el('div', 'sw-fonts'), list = S().customFonts || [];
    each(list, function(f, idx) {
      var row = el('div', 'sw-fontrow');
      var nm = el('span', 'sw-fontname', f.family); nm.style.fontFamily = '"' + f.family + '"';
      var rm = el('button', 'sw-rs', '×'); rm.type = 'button'; rm.title = 'Remove this font'; rm.setAttribute('aria-label', 'Remove font ' + f.family);
      rm.onclick = function() {
        var next = []; each(list, function(x, k) { if (k !== idx) next.push(x); });
        var p = { customFonts: next };
        each(['uiFont', 'cardFont', 'monoFont'], function(k) { if (S()[k] === f.family) p[k] = ''; });
        KanvazUI_Extended.updateSettings(p);
        if (KanvazBridge.appearanceRemove) KanvazBridge.appearanceRemove('font', f.file);
        refresh();
      };
      row.appendChild(nm); row.appendChild(rm); w.appendChild(row);
    });
    var b = el('button', 'sw-btn', 'Import a font'); b.type = 'button';
    var msg = el('div', 'sw-msg');
    b.onclick = function() {
      KanvazBridge.appearancePick('font').then(function(res) {
        if (!res || res.cancelled) return;
        if (!res.ok) { msg.textContent = res.error || 'That font could not be added.'; return; }
        var family = String(res.name || 'My font').replace(/[^\w\s.-]/g, '').slice(0, 40) || 'My font';
        KanvazUI_Extended.updateSettings({ customFonts: (S().customFonts || []).concat([{ family: family, file: res.file }]) });
        msg.textContent = family + ' was added. Pick it in the lists above.';
        setTimeout(refresh, 700);
      });
    };
    w.appendChild(b); w.appendChild(msg);
    return w;
  }
  function ctlBgFile() {
    var w = el('div', 'sw-bgfile'), bgv = S().panelBg || {}, kind = bgv.mode === 'video' ? 'video' : 'image';
    var nm = el('span', 'sw-fname', bgv.file ? (bgv.label || bgv.file) : 'No file chosen');
    var b = el('button', 'sw-btn', bgv.file ? 'Change' : 'Choose'); b.type = 'button';
    var msg = el('div', 'sw-msg');
    b.onclick = function() {
      KanvazBridge.appearancePick(kind).then(function(res) {
        if (!res || res.cancelled) return;
        if (!res.ok) { msg.textContent = res.error; return; }
        var old = (S().panelBg || {}).file;
        var nb = JSON.parse(JSON.stringify(S().panelBg || DEF().panelBg));
        nb.file = res.file; nb.ext = res.ext; nb.label = res.name + '.' + res.ext;
        commitTop('panelBg', nb, false);
        if (old && old !== res.file && KanvazBridge.appearanceRemove) KanvazBridge.appearanceRemove(kind, old);
        refresh();
      });
    };
    w.appendChild(nm); w.appendChild(b);
    if (bgv.file) {
      var rm = el('button', 'sw-btn', 'Remove'); rm.type = 'button';
      rm.onclick = function() {
        var nb = JSON.parse(JSON.stringify(S().panelBg)); var f = nb.file; nb.file = ''; nb.ext = ''; nb.label = '';
        commitTop('panelBg', nb, false);
        if (f && KanvazBridge.appearanceRemove) KanvazBridge.appearanceRemove(kind, f);
        refresh();
      };
      w.appendChild(rm);
    }
    w.appendChild(msg);
    return w;
  }
  function ctlReadability() {
    var w = el('div', 'sw-read'), info = typeof KanvazAppearance !== 'undefined' ? KanvazAppearance.getReadability() : null;
    var bgv = S().panelBg || {};
    if (!bgv.file) w.textContent = 'Choose a file to check readability.';
    else if (info && info.raised) w.textContent = 'Text would be hard to read on this picture, so Kanvaz raised the panel tint to ' + Math.round(Math.max(bgv.tint || 0, info.tint)) + '%.';
    else w.textContent = 'Text on the panels stays easy to read with these settings.';
    return w;
  }
  function ctlPreview() {
    var w = el('div', 'sw-prev');
    w.innerHTML = '<div class="sw-prev-card"><div class="sw-prev-h">Moodboard, scene 4</div><div class="sw-prev-p">Reference for the harbour at dusk. Warm rim light, long shadows, a little haze.</div>' +
      '<div class="sw-prev-row"><span class="sw-prev-btn">Open</span><span class="sw-prev-chip">1920 x 1080</span><span class="sw-prev-bar"><i></i></span></div></div>' +
      '<div class="sw-prev-note">A sample. Your board changes at the same time, so you can watch both.</div>';
    return w;
  }
  /* A small board with the task corner drawn where it will sit. It uses your own tasks, or a labelled sample when you have none. */
  function ctlTaskPreview() {
    var w = el('div', 'sw-tprev');
    var board = el('div', 'sw-tprev-board'); var box = el('div'); board.appendChild(box); w.appendChild(board);
    var opts = (typeof KanvazTaskTracker !== 'undefined') ? KanvazTaskTracker.widgetOpts(S().taskWidget) : null;
    var real = (typeof KanvazTaskTracker !== 'undefined') ? KanvazTaskTracker.getAll() : [];
    var list = real.length ? real : [{ id: 's1', text: 'Block in the lighting', done: true }, { id: 's2', text: 'Match the rim light to shot 12', done: false }, { id: 's3', text: 'Export the contact sheet', done: false }];
    if (opts) { opts.show = true; KanvazTaskTracker.drawWidget(box, opts, list, false); }
    w.appendChild(el('div', 'sw-prev-note', real.length ? 'Your tasks. The board changes at the same time.' : 'A sample, you have no tasks yet. The board changes at the same time.'));
    return w;
  }
  function ctlInstallInfo() {
    var w = el('div', 'sw-install', 'Reading install details');
    KanvazBridge.installInfo().then(function(f) {
      var how = !f.packaged ? 'Running from source, not installed' : f.portable ? 'Portable copy, nothing to uninstall' : 'Installed';
      w.innerHTML = '';
      w.appendChild(el('div', 'sw-i1', 'Kanvaz ' + f.version + ' (' + how + ')'));
      w.appendChild(el('div', 'sw-i2', f.installDir));
    }).catch(function() { w.textContent = 'Install details are not available here.'; });
    return w;
  }

  var ACTIONS = {
    islandReset: function() { if (typeof KanvazUI_Extended !== 'undefined') KanvazUI_Extended.updateSettings({ islandPos: 'top', islandFree: null }); },
    island: function() { if (typeof KanvazIsland !== 'undefined') KanvazIsland.openCustomise(); },
    repair: function() { if (typeof KanvazDoctor !== 'undefined') KanvazDoctor.open(); },
    openInstall: function() { KanvazBridge.installOpen('install'); },
    openData: function() { KanvazBridge.installOpen('data'); },
    reinstall: function() {
      var url = 'https://github.com/p4inz-code/kanvaz/releases/latest';
      if (typeof KanvazUI !== 'undefined' && KanvazUI.confirmExternalLink) KanvazUI.confirmExternalLink(url); else KanvazBridge.openExternal(url);
    },
    uninstall: function() {
      KanvazUI.showDialog('Uninstall Kanvaz?', 'Kanvaz will close and the uninstaller will start. Your boards are plain files and stay where you saved them.', [
        { label: 'Uninstall', cls: 'danger', action: function() {
          KanvazBridge.installUninstall().then(function(res) { if (res && !res.ok && KanvazUI.toast) KanvazUI.toast(res.error || 'The uninstaller could not be started.', 'error'); });
        } },
        { label: 'Cancel' }
      ]);
    }
  };
  function ctlButton(r) {
    var b = el('button', 'sw-btn' + (r.danger ? ' danger' : ''), r.button || 'Run'); b.type = 'button';
    b.onclick = function() { var f = ACTIONS[r.action]; if (f) f(); };
    return b;
  }

  function control(r) {
    switch (r.type) {
      case 'switch': return ctlSwitch(r);
      case 'seg': return ctlSeg(r);
      case 'select': return ctlSelect(r);
      case 'binding': return ctlBinding(r);
      case 'slider': return ctlSlider(r);
      case 'number': return ctlNumber(r);
      case 'color': return ctlColor(r);
      case 'accent': return ctlAccent(r);
      case 'font': return ctlFont(r);
      case 'bgfile': return ctlBgFile(r);
      case 'button': return ctlButton(r);
      default: return null;
    }
  }

  function highlight(node, text, tk) {
    var low = text.toLowerCase(), at = -1, len = 0, i;
    for (i = 0; i < tk.length; i++) { var p = low.indexOf(tk[i]); if (p !== -1 && (at === -1 || p < at)) { at = p; len = tk[i].length; } }
    if (at < 0) { node.textContent = text; return; }
    node.appendChild(document.createTextNode(text.slice(0, at)));
    node.appendChild(el('mark', '', text.slice(at, at + len)));
    node.appendChild(document.createTextNode(text.slice(at + len)));
  }

  function buildRow(r, tk, crumb) {
    if (r.type === 'preview') return ctlPreview();
    if (r.type === 'taskpreview') return ctlTaskPreview();
    if (r.type === 'wheeleditor') { var we = el('div', 'rme sw-row wide'); if (typeof KanvazRadial !== 'undefined') KanvazRadial.renderEditor(we); return we; }
    if (r.type === 'readability') { var rr = el('div', 'sw-row wide'); rr.appendChild(ctlReadability()); return rr; }
    if (r.type === 'installinfo') { var ir = el('div', 'sw-row wide'); ir.appendChild(ctlInstallInfo()); return ir; }
    var row = el('div', 'sw-row' + (r.type === 'fonts' ? ' stack' : '')), t = el('div', 'sw-t'), nm = el('div', 'sw-n');
    highlight(nm, r.label, tk || []); t.appendChild(nm);
    if (crumb) t.appendChild(el('div', 'sw-crumb', crumb));
    if (r.help) t.appendChild(el('div', 'sw-h', r.help));
    row.appendChild(t);
    if (r.key && r.type !== 'fonts' && !isDefault(r)) {
      row.appendChild(el('span', 'sw-chg', 'changed'));
      var rs = el('button', 'sw-rs', '↺'); rs.type = 'button'; rs.title = 'Back to the default'; rs.setAttribute('aria-label', 'Reset ' + r.label + ' to the default');
      rs.onclick = function() { resetRow(r); refresh(); };
      row.appendChild(rs);
    }
    if (r.type === 'fonts') { row.appendChild(ctlFonts()); return row; }
    var c = control(r); if (c) row.appendChild(c);
    return row;
  }

  /* ---------- window ---------- */
  /* One line icon per group, same 24 grid and 1.6 stroke as the side panel icons. */
  var RAIL_ICONS = {
    appearance: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18" fill="currentColor" stroke="none" opacity=".35"/>',
    canvas: '<rect x="3" y="3" width="18" height="18"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
    menu: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>',
    cards: '<rect x="3" y="5" width="14" height="14"/><path d="M7 5V3h14v14h-2"/>',
    window: '<rect x="3" y="4" width="18" height="16"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
    files: '<path d="M4 4h10l4 4v12H4z"/><path d="M14 4v4h4"/>',
    keys: '<rect x="2" y="6" width="20" height="12"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    plugins: '<path d="M9 3v4M15 3v4"/><path d="M6 7h12v5a6 6 0 0 1-12 0z"/><path d="M12 18v3"/>',
    advanced: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'
  };

  function renderRail(G) {
    railEl.innerHTML = '';
    each(G, function(g) {
      var n = changedIn(g), b = el('button', 'sw-rb' + (g.id === currentGroup && !query ? ' on' : '')); b.type = 'button';
      var ic = el('span', 'sw-ic'); ic.setAttribute('aria-hidden', 'true');
      ic.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (RAIL_ICONS[g.id] || RAIL_ICONS.advanced) + '</svg>';
      b.appendChild(ic);
      b.appendChild(el('span', 'sw-rn', g.name));
      if (n) b.appendChild(el('span', 'sw-cnt', String(n)));
      b.onclick = function() { currentGroup = g.id; query = ''; searchEl.value = ''; refresh(); };
      railEl.appendChild(b);
    });
  }

  function renderBody(G) {
    bodyEl.innerHTML = '';
    if (query) {
      var tk = M.tokens(query), hits = M.search(G, query);
      bodyEl.appendChild(el('div', 'sw-title', hits.length ? hits.length + (hits.length === 1 ? ' setting' : ' settings') : 'Nothing found'));
      each(hits, function(it) { bodyEl.appendChild(buildRow(it.row, tk, it.group.name + ' / ' + it.section.name)); });
      if (!hits.length) bodyEl.appendChild(el('div', 'sw-empty', 'No setting matches "' + query + '". Try one word, like font, grid, size or key. Keys, plugins and the advanced tools are in their own groups on the left.'));
      return;
    }
    var g = null; each(G, function(x) { if (x.id === currentGroup) g = x; }); if (!g) g = G[0];
    bodyEl.appendChild(el('div', 'sw-title', g.name));
    if (g.blurb) bodyEl.appendChild(el('div', 'sw-blurb', g.blurb));
    if (g.legacy) {
      if (g.id === 'plugins') { var ph = el('div', 'sw-plugins'); bodyEl.appendChild(ph); KanvazUI_Extended.renderPluginsScreen(ph); }
      var host = el('div', 'sw-legacy'); bodyEl.appendChild(host);
      KanvazUI_Extended.renderSettingsInto(host, { only: g.legacy });
      if (g.id === 'plugins') {
        /* The new Plugins screen above replaces the old list and its two buttons. Blender and each plugin's own
           settings panel stay. */
        var panel = host.firstChild, kids = panel ? [].slice.call(panel.children) : [];
        for (var ki = 0; ki < kids.length; ki++) {
          if (kids[ki].textContent === 'Plugins' && /uppercase|font-weight/.test(kids[ki].getAttribute('style') || '')) {
            for (var rm = ki; rm < ki + 4 && rm < kids.length; rm++) panel.removeChild(kids[rm]);
            break;
          }
        }
      }
      return;
    }
    each(g.sections, function(sec) {
      var rows = []; each(sec.rows, function(r) { if (visible(r)) rows.push(r); });
      if (!rows.length) return;
      bodyEl.appendChild(el('div', 'sw-sec', sec.name));
      each(rows, function(r) { bodyEl.appendChild(buildRow(r, [], '')); });
    });
  }

  function renderFoot() {
    footEl.innerHTML = '';
    var n = changedAll();
    footEl.appendChild(el('span', 'sw-saved', 'Changes save as you make them.'));
    footEl.appendChild(el('span', 'sw-sp'));
    footEl.appendChild(el('span', 'sw-count', n + ' changed from the default'));
    var rb = el('button', 'sw-btn', 'Reset all'); rb.type = 'button'; rb.disabled = n === 0;
    rb.onclick = function() {
      each(M.flat(groups()), function(it) { if (it.row.key && it.row.type !== 'fonts' && !isDefault(it.row)) resetRow(it.row); });
      refresh();
    };
    footEl.appendChild(rb);
  }

  function refresh() {
    if (!winEl) return;
    var G = groups(), keep = bodyEl.scrollTop;
    renderRail(G); renderBody(G); renderFoot();
    bodyEl.scrollTop = keep;
  }

  function onKey(e) {
    if (!winEl) return;
    if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); close(); return; }
    var typing = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')))) { e.preventDefault(); e.stopPropagation(); searchEl.focus(); searchEl.select(); }
  }

  /* A click on the board closes Settings, the way a popover does. The island keeps its own clicks. */
  function onCanvasDown(e) {
    if (e.button !== 0 || !winEl) return;
    if (e.target && e.target.closest && e.target.closest('.island')) return;
    close();
  }

  function open(group) {
    if (winEl) { if (group) { currentGroup = group; query = ''; searchEl.value = ''; refresh(); } return; }
    if (group) currentGroup = group;
    winEl = el('div', 'sw-win'); winEl.setAttribute('role', 'dialog'); winEl.setAttribute('aria-label', 'Settings');
    var hd = el('div', 'sw-hd');
    hd.appendChild(el('h2', '', 'Settings'));
    var sf = el('div', 'sw-search');
    searchEl = document.createElement('input'); searchEl.type = 'text'; searchEl.placeholder = 'Search every setting'; searchEl.setAttribute('aria-label', 'Search every setting'); searchEl.setAttribute('autocomplete', 'off');
    searchEl.addEventListener('input', function() { query = searchEl.value.trim().toLowerCase(); refresh(); });
    searchEl.addEventListener('keydown', function(e) { if (e.key === 'Escape' && searchEl.value) { e.stopPropagation(); searchEl.value = ''; query = ''; refresh(); } });
    sf.appendChild(searchEl); hd.appendChild(sf);
    var x = el('button', 'sw-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close Settings'); x.onclick = close; hd.appendChild(x);
    winEl.appendChild(hd); winEl.appendChild(el('div', 'sw-rule'));
    var mid = el('div', 'sw-mid'); railEl = el('div', 'sw-rail'); bodyEl = el('div', 'sw-body');
    mid.appendChild(railEl); mid.appendChild(bodyEl); winEl.appendChild(mid);
    footEl = el('div', 'sw-ft'); winEl.appendChild(footEl);
    document.body.appendChild(winEl);
    document.addEventListener('keydown', onKey, true);
    var cc = document.getElementById('canvas-container');
    if (cc) cc.addEventListener('mousedown', onCanvasDown, true);
    refresh();
    var rb = document.getElementById('rail-settings'); if (rb) rb.classList.add('active');
    /* The search box is not focused on open: pressing S then typing must not type into it. Press / or Ctrl+F in the window to search. */
    var firstRail = railEl.querySelector('.sw-rb.on, .sw-rb'); if (firstRail) firstRail.focus();
  }

  function close() {
    if (!winEl) return;
    document.removeEventListener('keydown', onKey, true);
    var cc = document.getElementById('canvas-container');
    if (cc) cc.removeEventListener('mousedown', onCanvasDown, true);
    if (winEl.parentNode) winEl.parentNode.removeChild(winEl);
    winEl = bodyEl = railEl = searchEl = footEl = null; query = '';
    var rb = document.getElementById('rail-settings'); if (rb) rb.classList.remove('active');
    if (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.closeSettingsSection) KanvazUI_Extended.closeSettingsSection();
  }

  /* The Command Palette entries "Settings: <name>" open the window with the name already searched. */
  function openSearch(label) {
    open();
    var words = M.tokens(label);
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

  if (typeof KanvazAppearance !== 'undefined') {
    KanvazAppearance.onChange(function() {
      if (!winEl || !bodyEl) return;
      var r = bodyEl.querySelector('.sw-read');
      if (r) r.parentNode.replaceChild(ctlReadability(), r);
    });
  }

  return { open: open, openSearch: openSearch, close: close, toggle: toggle, isOpen: isOpen, refresh: refresh, groups: groups };
})();
