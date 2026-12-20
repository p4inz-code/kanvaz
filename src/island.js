/* island.js — the floating toolbar over the canvas.

   Board and Map, zoom, fit and crop are always on show. The > slides the tools out: Select, a
   new note, a picture, and the draw tools that used to live in a separate Scratch mode. The
   buttons themselves are plain markup in index.html and keep their old ids, so app.js,
   canvas.js and scratch-board.js still find them. This file only adds what is new: the tray,
   the buttons that did not exist before, and tooltips that read the live key bindings. */

var KanvazIsland = (function() {

  var island = null;
  var tray = null;
  var chev = null;
  var open = false;

  function el(id) { return document.getElementById(id); }

  /* Tooltips show the key the person actually has, not the default. */
  function labelled(text, id) {
    var key = (typeof KanvazShortcuts !== 'undefined' && KanvazShortcuts.labelFor) ? KanvazShortcuts.labelFor(id) : '';
    return key ? text + ' (' + key + ')' : text;
  }

  function refreshTitles() {
    var map = [
      ['scratch-tool-select', 'Select', 'scratch.select'],
      ['island-hand', 'Hand: drag to pan', 'core.handTool'],
      ['island-text', 'Text: click the board to place text', 'core.textTool'],
      ['scratch-tool-pen', 'Pen', 'scratch.tool1'],
      ['scratch-tool-highlighter', 'Highlighter', 'scratch.tool2'],
      ['scratch-tool-line', 'Line', 'scratch.tool3'],
      ['scratch-tool-arrow', 'Arrow', 'scratch.tool4'],
      ['scratch-tool-rect', 'Rectangle', 'scratch.tool5'],
      ['scratch-tool-ellipse', 'Ellipse', 'scratch.tool6'],
      ['scratch-tool-eraser', 'Eraser', 'scratch.tool7'],
      ['btn-view-map', 'Map view', 'core.mapView'],
      ['btn-island-tray', open ? 'Hide tools' : 'Show tools', 'core.tools'],
      ['btn-fit', 'Fit all cards', 'core.zoomFit'],
      ['zoom-display', 'Reset zoom', 'core.zoomReset']
    ];
    for (var i = 0; i < map.length; i++) {
      var b = el(map[i][0]);
      if (b) b.title = labelled(map[i][1], map[i][2]);
    }
  }

  function setOpen(on) {
    open = !!on;
    if (!island) return;
    island.classList.toggle('open', open);
    if (chev) chev.setAttribute('aria-expanded', open ? 'true' : 'false');
    refreshTitles();
  }

  function toggleTray() {
    if (island && island.classList.contains('island-map')) return;   /* the tools are for the board */
    setOpen(!open);
    /* 9.9.13 (issue 64): remember it. A new install starts with the tools shown, so nobody has to guess what is in the tray. */
    if (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.updateSettings) KanvazUI_Extended.updateSettings({ islandTrayOpen: open });
  }

  function restoreTray() {
    var s = (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : null;
    setOpen(!(s && s.islandTrayOpen === false));
    onViewChange();
  }

  /* Map View has no draw layer, so the tray goes away there and comes back on the board. */
  function onViewChange() {
    if (!island) return;
    var inMap = typeof KanvazMapView !== 'undefined' && KanvazMapView.isActive && KanvazMapView.isActive();
    island.classList.toggle('island-map', !!inMap);
    if (inMap && textArmed) setTextTool(false);
    if (inMap) island.classList.remove('open');
    else island.classList.toggle('open', open);
  }

  function setHand(on) {
    if (on && textArmed) setTextTool(false);
    KanvazCanvas.setHandTool(on);
    var b = el('island-hand');
    if (b) b.classList.toggle('scratch-tool-active', !!on);
    if (on && typeof KanvazScratchBoard !== 'undefined') KanvazScratchBoard.setTool('select');
  }


  /* ── Text tool (9.9.7, issue 50) ──
     Click the Text button (or press X), then click the board: a floating text card is placed and the caret is in it. Drag instead of
     clicking to set its width. One card, then the tool goes back to Select. Esc cancels. */
  var textArmed = false, textHint = null, textBox = null, textStart = null;

  function isTextArmed() { return textArmed; }

  function setTextTool(on) {
    on = !!on;
    if (on === textArmed) return;
    if (on && typeof KanvazMapView !== 'undefined' && KanvazMapView.isActive && KanvazMapView.isActive()) return;
    textArmed = on;
    var b = el('island-text');
    if (b) b.classList.toggle('scratch-tool-active', on);
    document.body.classList.toggle('kz-text-armed', on);
    if (on) {
      if (KanvazCanvas.isHandTool && KanvazCanvas.isHandTool()) setHand(false);
      if (typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.setTool) KanvazScratchBoard.setTool('select');
      if (!textHint) {
        textHint = document.createElement('div');
        textHint.id = 'island-text-hint';
        textHint.setAttribute('role', 'status');
        textHint.textContent = 'Click to place text, or drag to set its width. Esc cancels.';
        document.body.appendChild(textHint);
      }
      var ir = island ? island.getBoundingClientRect() : { left: window.innerWidth / 2, bottom: 80, width: 0 };
      textHint.style.left = Math.round(ir.left + ir.width / 2) + 'px';
      textHint.style.top = Math.round(ir.bottom + 12) + 'px';
      textHint.classList.add('on');
      document.addEventListener('mousedown', onTextDown, true);
    } else {
      if (textHint) textHint.classList.remove('on');
      document.removeEventListener('mousedown', onTextDown, true);
      endTextDrag();
    }
  }

  function endTextDrag() {
    document.removeEventListener('mousemove', onTextMove, true);
    document.removeEventListener('mouseup', onTextUp, true);
    if (textBox && textBox.parentNode) textBox.parentNode.removeChild(textBox);
    textBox = null; textStart = null;
  }

  function overCanvas(e) {
    var t = e.target;
    if (!t || !t.closest) return false;
    if (t.closest('#island, .rt-bar, #minimap-wrap, #side-panel, #titlebar, #statusbar, .island-ov, .kz-dd-list, #dialog-overlay, #context-menu')) return false;
    return !!t.closest('#canvas-container');
  }

  function onTextDown(e) {
    if ((KanvazCanvas.isPanGesture && KanvazCanvas.isPanGesture(e)) || (KanvazCanvas.isZoomGesture && KanvazCanvas.isZoomGesture(e))) return;   /* the pan or zoom key moves the view */
    if (e.button !== 0 || !overCanvas(e)) return;
    e.preventDefault();
    e.stopPropagation();
    textStart = { x: e.clientX, y: e.clientY };
    textBox = document.createElement('div');
    textBox.id = 'island-text-box';
    document.body.appendChild(textBox);
    positionTextBox(e.clientX, e.clientY);
    document.addEventListener('mousemove', onTextMove, true);
    document.addEventListener('mouseup', onTextUp, true);
  }

  function positionTextBox(x, y) {
    if (!textBox || !textStart) return;
    var l = Math.min(textStart.x, x), w = Math.abs(x - textStart.x);
    textBox.style.left = l + 'px'; textBox.style.top = (textStart.y - 2) + 'px';
    textBox.style.width = Math.max(2, w) + 'px'; textBox.style.height = '34px';
    textBox.classList.toggle('drag', w > 6);
  }

  function onTextMove(e) { positionTextBox(e.clientX, e.clientY); }

  function onTextUp(e) {
    e.preventDefault();
    e.stopPropagation();
    var s = textStart, dx = Math.abs(e.clientX - (s ? s.x : e.clientX));
    var scale = KanvazCanvas.getScale ? KanvazCanvas.getScale() : 1;
    var left = s ? Math.min(s.x, e.clientX) : e.clientX, top = s ? s.y : e.clientY;
    endTextDrag();
    setTextTool(false);
    if (!s) return;
    var p = KanvazCanvas.screenToWorld(left, top - 2);
    var width = dx > 6 ? Math.max(80, dx / scale) : undefined;
    KanvazCards.createTextCard(Math.round(p.x), Math.round(p.y), width);
  }

  function viewCenterWorld() {
    var c = el('canvas-container');
    var r = c.getBoundingClientRect();
    return KanvazCanvas.screenToWorld(r.left + r.width / 2, r.top + r.height / 2);
  }


  /* ── Customise the island (9.9.0) ──
     A person can hide any default tool and add up to four of their own: any command in the palette becomes a
     button at the end of the tray. Saved with the other settings (islandHidden, islandCustom). Right-click the
     island, or use the Settings row or the command palette entry, to open the panel. */

  var DEFAULT_TOOLS = [
    ['scratch-tool-select', 'Select'], ['island-hand', 'Hand'], ['island-note', 'New note'], ['island-text', 'Text'], ['island-frame', 'Frame'],
    ['island-picture', 'Add a picture'], ['scratch-tool-pen', 'Pen'], ['scratch-tool-highlighter', 'Highlighter'],
    ['scratch-tool-line', 'Line'], ['scratch-tool-arrow', 'Arrow'], ['scratch-tool-rect', 'Rectangle'],
    ['scratch-tool-ellipse', 'Ellipse'], ['scratch-tool-eraser', 'Eraser'], ['scratch-tool-clear', 'Clean board']
  ];
  var MAX_CUSTOM = 4;

  function islandSettings() {
    var s = (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : null;
    return {
      hidden: (s && Array.isArray(s.islandHidden)) ? s.islandHidden : [],
      custom: (s && Array.isArray(s.islandCustom)) ? s.islandCustom.slice(0, MAX_CUSTOM) : []
    };
  }


  /* Custom island tools show an icon, not cut-off text (owner, 2026-12-06). The icon is picked from the
     command name; the full name is the hint and the accessible name. */
  var CUSTOM_ICONS = {
    'copy': '<rect width="14" height="14" x="8" y="8" rx="2" ry="2" /> <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />',
    'trash-2': '<path d="M10 11v6" /> <path d="M14 11v6" /> <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /> <path d="M3 6h18" /> <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />',
    'layout-grid': '<rect width="7" height="7" x="3" y="3" rx="1" /> <rect width="7" height="7" x="14" y="3" rx="1" /> <rect width="7" height="7" x="14" y="14" rx="1" /> <rect width="7" height="7" x="3" y="14" rx="1" />',
    'pin': '<path d="M12 17v5" /> <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />',
    'crop': '<path d="M6 2v14a2 2 0 0 0 2 2h14" /> <path d="M18 22V8a2 2 0 0 0-2-2H2" />',
    'pencil': '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /> <path d="m15 5 4 4" />',
    'sliders-horizontal': '<path d="M10 5H3" /> <path d="M12 19H3" /> <path d="M14 3v4" /> <path d="M16 17v4" /> <path d="M21 12h-9" /> <path d="M21 19h-5" /> <path d="M21 5h-7" /> <path d="M8 10v4" /> <path d="M8 12H3" />',
    'frame': '<line x1="22" x2="2" y1="6" y2="6" /> <line x1="22" x2="2" y1="18" y2="18" /> <line x1="6" x2="6" y1="2" y2="22" /> <line x1="18" x2="18" y1="2" y2="22" />',
    'type': '<path d="M12 4v16" /> <path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2" /> <path d="M9 20h6" />',
    'arrow-up': '<path d="m5 12 7-7 7 7" /> <path d="M12 19V5" />',
    'arrow-left': '<path d="m12 19-7-7 7-7" /> <path d="M19 12H5" />',
    'download': '<path d="M12 15V3" /> <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /> <path d="m7 10 5 5 5-5" />',
    'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /> <path d="m9 12 2 2 4-4" />',
    'link': '<path d="m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13" /> <path d="m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11" /> <path d="m9 15 6-6" />',
    'rotate-cw': '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /> <path d="M21 3v5h-5" />',
    'palette': '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" /> <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /> <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /> <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /> <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />',
    'eye-off': '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49" /> <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" /> <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" /> <path d="m2 2 20 20" />',
    'layers': '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" /> <path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12" /> <path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17" />',
    'star': '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z" />',
    'undo-2': '<path d="M9 14 4 9l5-5" /> <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11" />',
    'search': '<path d="m21 21-4.34-4.34" /> <circle cx="11" cy="11" r="8" />',
    'settings': '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" /> <circle cx="12" cy="12" r="3" />',
    'keyboard': '<path d="M10 8h.01" /> <path d="M12 12h.01" /> <path d="M14 8h.01" /> <path d="M16 12h.01" /> <path d="M18 8h.01" /> <path d="M6 8h.01" /> <path d="M7 16h10" /> <path d="M8 12h.01" /> <rect width="20" height="16" x="2" y="4" rx="2" />',
    'plus': '<path d="M5 12h14" /> <path d="M12 5v14" />',
    'maximize': '<path d="M8 3H5a2 2 0 0 0-2 2v3" /> <path d="M21 8V5a2 2 0 0 0-2-2h-3" /> <path d="M3 16v3a2 2 0 0 0 2 2h3" /> <path d="M16 21h3a2 2 0 0 0 2-2v-3" />',
    'command': '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3" />',
    'image': '<rect width="18" height="18" x="3" y="3" rx="2" ry="2" /> <circle cx="9" cy="9" r="2" /> <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />',
    'timer': '<line x1="10" x2="14" y1="2" y2="2" /> <line x1="12" x2="15" y1="14" y2="11" /> <circle cx="12" cy="14" r="8" />'
  };
  var ICON_WORDS = [
    ['duplicate','copy'],['copy','copy'],['delete','trash-2'],['remove','trash-2'],['group','layout-grid'],['grid','layout-grid'],['pin','pin'],['crop','crop'],
    ['annotate','pencil'],['draw','pencil'],['propert','sliders-horizontal'],['frame','frame'],['rename','type'],['text','type'],['forward','arrow-up'],['front','arrow-up'],
    ['back','arrow-left'],['export','download'],['save','download'],['lock','shield-check'],['link','link'],['rotate','rotate-cw'],['colo','palette'],['theme','palette'],
    ['hide','eye-off'],['layer','layers'],['star','star'],['undo','undo-2'],['search','search'],['find','search'],['setting','settings'],['shortcut','keyboard'],['key','keyboard'],
    ['new','plus'],['add','plus'],['fit','maximize'],['zoom','maximize'],['image','image'],['picture','image'],['timer','timer']
  ];
  function customIconFor(cmd) {
    var l = (cmd.label || cmd.id || '').toLowerCase(), i;
    for (i = 0; i < ICON_WORDS.length; i++) if (l.indexOf(ICON_WORDS[i][0]) !== -1) return CUSTOM_ICONS[ICON_WORDS[i][1]];
    return CUSTOM_ICONS['command'];
  }
  function customSvg(cmd) {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + customIconFor(cmd) + '</svg>';
  }

  function saveIsland(hidden, custom) {
    if (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.updateSettings) KanvazUI_Extended.updateSettings({ islandHidden: hidden, islandCustom: custom });
    applyCustomisation();
  }

  function applyCustomisation() {
    if (!tray) return;
    var st = islandSettings(), i;
    for (i = 0; i < DEFAULT_TOOLS.length; i++) {
      var b = el(DEFAULT_TOOLS[i][0]);
      if (b) b.classList.toggle('island-user-hidden', st.hidden.indexOf(DEFAULT_TOOLS[i][0]) !== -1);
    }
    var old = tray.querySelectorAll('.island-custom');
    for (i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
    for (i = 0; i < st.custom.length; i++) {
      (function(cid) {
        var cmd = (typeof KanvazCommands !== 'undefined') ? KanvazCommands.getCommand(cid) : null;
        if (!cmd) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'scratch-tool-btn island-custom';
        btn.innerHTML = customSvg(cmd);
        btn.title = cmd.label + (cmd.shortcut ? ' (' + cmd.shortcut + ')' : '');
        btn.setAttribute('aria-label', cmd.label);
        btn.addEventListener('click', function() { KanvazCommands.runCommand(cid, {}); });
        tray.appendChild(btn);
      })(st.custom[i]);
    }
  }

  function openCustomise() {
    if (document.getElementById('island-custom-overlay')) return;
    var st = islandSettings();
    var hidden = st.hidden.slice(), custom = st.custom.slice();
    var picking = false, query = '';
    var ov = document.createElement('div');
    ov.id = 'island-custom-overlay';
    ov.className = 'isl-ov';
    var box = document.createElement('div');
    box.className = 'isl-box';
    ov.appendChild(box);

    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); document.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); if (picking) { picking = false; render(); } else close(); } }
    function commit() { saveIsland(hidden, custom); render(); }
    function mk(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }

    function render() {
      box.innerHTML = '';
      var head = mk('div', 'isl-head');
      head.appendChild(mk('h2', '', 'Island'));
      head.appendChild(mk('p', '', 'Click a tool to show or hide it. Fill up to ' + MAX_CUSTOM + ' slots with any command.'));
      box.appendChild(head);

      /* A live strip of the island: every default tool, one click to hide or show it. */
      var strip = mk('div', 'isl-strip');
      for (var di = 0; di < DEFAULT_TOOLS.length; di++) (function(t) {
        var src = el(t[0]);
        var b = mk('button', 'isl-tool' + (hidden.indexOf(t[0]) !== -1 ? ' off' : ''));
        b.type = 'button';
        b.title = t[1] + (hidden.indexOf(t[0]) !== -1 ? ' (hidden, click to show)' : ' (click to hide)');
        b.innerHTML = src ? src.innerHTML : t[1];
        b.setAttribute('aria-pressed', hidden.indexOf(t[0]) === -1 ? 'true' : 'false');
        b.addEventListener('click', function() {
          var at = hidden.indexOf(t[0]);
          if (at > -1) hidden.splice(at, 1); else hidden.push(t[0]);
          commit();
        });
        strip.appendChild(b);
      })(DEFAULT_TOOLS[di]);
      box.appendChild(strip);
      box.appendChild(mk('div', 'isl-cap', hidden.length ? hidden.length + ' hidden' : 'All default tools shown'));

      box.appendChild(mk('h3', '', 'Your tools, ' + custom.length + ' of ' + MAX_CUSTOM));
      var slots = mk('div', 'isl-slots');
      for (var si = 0; si < MAX_CUSTOM; si++) (function(idx) {
        var cid = custom[idx], cmd = cid ? KanvazCommands.getCommand(cid) : null;
        if (cid) {
          var f = mk('div', 'isl-slot full');
          f.appendChild(mk('span', 'isl-slot-name', cmd ? cmd.label : cid));
          var x = mk('button', 'isl-x', '\u00d7'); x.type = 'button'; x.title = 'Remove';
          x.addEventListener('click', function() { custom.splice(idx, 1); commit(); });
          f.appendChild(x);
          slots.appendChild(f);
        } else {
          var e = mk('button', 'isl-slot empty', '+'); e.type = 'button'; e.title = 'Add a command';
          e.addEventListener('click', function() { picking = true; query = ''; render(); });
          slots.appendChild(e);
        }
      })(si);
      box.appendChild(slots);

      if (picking && custom.length < MAX_CUSTOM) {
        var pick = mk('div', 'isl-pick');
        var inp = document.createElement('input');
        inp.type = 'text'; inp.className = 'isl-search'; inp.placeholder = 'Search commands'; inp.value = query;
        var list = mk('div', 'isl-list');
        function fill() {
          list.innerHTML = '';
          var q = query.toLowerCase(), n = 0;
          var cmds = KanvazCommands.getPaletteCommands().slice().sort(function(a, b) { return a.label < b.label ? -1 : 1; });
          for (var mi = 0; mi < cmds.length && n < 60; mi++) {
            var c = cmds[mi];
            if (custom.indexOf(c.id) !== -1 || (q && c.label.toLowerCase().indexOf(q) === -1)) continue;
            (function(c) {
              var r = mk('button', 'isl-item', c.label); r.type = 'button';
              if (c.shortcut) r.appendChild(mk('kbd', '', c.shortcut));
              r.addEventListener('click', function() { custom.push(c.id); picking = false; commit(); });
              list.appendChild(r);
            })(c);
            n++;
          }
          if (!n) list.appendChild(mk('div', 'isl-cap', 'No command matches.'));
        }
        inp.addEventListener('input', function() { query = inp.value; fill(); });
        pick.appendChild(inp); pick.appendChild(list);
        box.appendChild(pick);
        fill();
        setTimeout(function() { inp.focus(); }, 0);
      }

      var ft = mk('div', 'isl-ft');
      var rs = mk('button', 'btn', 'Reset to default'); rs.type = 'button';
      rs.addEventListener('click', function() { hidden = []; custom = []; picking = false; commit(); });
      var dn = mk('button', 'btn primary', 'Done'); dn.type = 'button';
      dn.addEventListener('click', close);
      ft.appendChild(rs); ft.appendChild(dn);
      box.appendChild(ft);
    }
    render();
    ov.addEventListener('mousedown', function(e) { if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
  }

  /* Where the island sits. 'free' uses islandFree, the top-left corner as fractions of the board, so it
     stays in the same place when the window is resized. */
  var POS = ['top', 'bottom', 'left', 'right', 'free'];
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function applyPosition(s) {
    if (!island) return;
    s = s || (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings ? KanvazUI_Extended.getSettings() : null) || {};
    var pos = POS.indexOf(s.islandPos) === -1 ? 'top' : s.islandPos;
    var f = s.islandFree;
    if (pos === 'free' && !(f && typeof f.x === 'number' && typeof f.y === 'number')) pos = 'top';
    for (var i = 0; i < POS.length; i++) island.classList.remove('island-pos-' + POS[i]);
    island.classList.add('island-pos-' + pos);
    island.style.left = ''; island.style.top = '';
    if (pos === 'free') {
      var cc = el('canvas-container'); if (!cc) return;
      var cw = cc.clientWidth, ch = cc.clientHeight;
      island.style.left = Math.round(clamp(f.x * cw, 0, Math.max(0, cw - island.offsetWidth))) + 'px';
      island.style.top = Math.round(clamp(f.y * ch, 0, Math.max(0, ch - island.offsetHeight))) + 'px';
    }
  }

  /* The grip: drag to put the island anywhere on the board, double-click to send it back to the top. */
  function initGrip() {
    var grip = document.createElement('div');
    grip.className = 'island-grip'; grip.setAttribute('role', 'button'); grip.setAttribute('tabindex', '0');
    grip.setAttribute('aria-label', 'Move the island. Arrow keys nudge it, double-click puts it back'); grip.title = 'Drag to move the island. Double-click puts it back';
    grip.innerHTML = '<svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg>';
    island.insertBefore(grip, island.firstChild);
    var drag = null;
    function save(left, top) {
      var cc = el('canvas-container'); if (!cc) return;
      var cw = cc.clientWidth || 1, ch = cc.clientHeight || 1;
      if (typeof KanvazUI_Extended !== 'undefined') KanvazUI_Extended.updateSettings({ islandPos: 'free', islandFree: { x: clamp(left / cw, 0, 1), y: clamp(top / ch, 0, 1) } });
    }
    grip.addEventListener('pointerdown', function(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      var cc = el('canvas-container'), r = island.getBoundingClientRect(), cr = cc.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, cr: cr, moved: false };
      island.classList.add('island-pos-free'); island.classList.add('island-dragging');
      try { grip.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    });
    grip.addEventListener('pointermove', function(e) {
      if (!drag) return;
      drag.moved = true;
      var cc = el('canvas-container');
      var left = clamp(e.clientX - drag.cr.left - drag.dx, 0, Math.max(0, cc.clientWidth - island.offsetWidth));
      var top = clamp(e.clientY - drag.cr.top - drag.dy, 0, Math.max(0, cc.clientHeight - island.offsetHeight));
      island.style.left = Math.round(left) + 'px'; island.style.top = Math.round(top) + 'px';
    });
    function end() {
      if (!drag) return;
      var moved = drag.moved; drag = null;
      island.classList.remove('island-dragging');
      if (moved) save(parseFloat(island.style.left) || 0, parseFloat(island.style.top) || 0); else applyPosition();
    }
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', function() { if (typeof KanvazUI_Extended !== 'undefined') KanvazUI_Extended.updateSettings({ islandPos: 'top', islandFree: null }); });
    /* Keyboard: arrows nudge by 10px (Shift 40), so the island can be placed without a mouse or pen. */
    grip.addEventListener('keydown', function(e) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      var cc = el('canvas-container'), r = island.getBoundingClientRect(), cr = cc.getBoundingClientRect(), step = e.shiftKey ? 40 : 10;
      var left = clamp(r.left - cr.left + d[0] * step, 0, Math.max(0, cc.clientWidth - island.offsetWidth));
      var top = clamp(r.top - cr.top + d[1] * step, 0, Math.max(0, cc.clientHeight - island.offsetHeight));
      island.classList.add('island-pos-free');
      island.style.left = Math.round(left) + 'px'; island.style.top = Math.round(top) + 'px';
      save(left, top);
    });
    window.addEventListener('resize', function() { applyPosition(); });
  }

  function init() {
    island = el('island');
    if (!island) return;
    initGrip();
    tray = el('island-tray');
    chev = el('btn-island-tray');

    /* The island sits on the canvas, so its clicks, wheel turns and drags must not also pan or
       zoom the board underneath. */
    var stop = ['mousedown', 'mouseup', 'auxclick', 'dblclick', 'contextmenu', 'wheel', 'pointerdown'];
    for (var i = 0; i < stop.length; i++) {
      island.addEventListener(stop[i], function(e) { e.stopPropagation(); });
    }

    if (chev) chev.addEventListener('click', toggleTray);

    var fit = el('btn-fit');
    if (fit) fit.addEventListener('click', function() { KanvazCanvas.zoomFit(); });

    var crop = el('btn-island-crop');
    if (crop) crop.addEventListener('click', function() {
      if (typeof KanvazCommands !== 'undefined') KanvazCommands.runCommand('core.cropSelected', {});
    });

    var note = el('island-note');
    if (note) note.addEventListener('click', function() {
      var p = viewCenterWorld();
      KanvazCards.createNote(p.x - 120, p.y - 80);
    });

    var textBtn = el('island-text');
    if (textBtn) textBtn.addEventListener('click', function() { setTextTool(!textArmed); });

    var frame = el('island-frame');
    if (frame) frame.addEventListener('click', function() {
      var p = viewCenterWorld();
      KanvazCards.createFrame(p.x - 240, p.y - 160);
    });

    var hand = el('island-hand');
    if (hand) hand.addEventListener('click', function() { setHand(!KanvazCanvas.isHandTool()); });

    /* Picking Select or any draw tool puts the Hand down. */
    var toolBtns = document.querySelectorAll('.scratch-tool-btn[data-tool]');
    for (var tb = 0; tb < toolBtns.length; tb++) {
      toolBtns[tb].addEventListener('click', function() { setHand(false); });
    }

    var pic = el('island-picture');
    if (pic) pic.addEventListener('click', function() {
      var b = el('btn-import');
      if (b) b.click();
    });

    var zoomDisplay = el('zoom-display');
    if (zoomDisplay) zoomDisplay.addEventListener('click', function() { KanvazCanvas.zoomReset(); });

    island.addEventListener('contextmenu', function(e) { e.preventDefault(); openCustomise(); });
    var more = el('island-more');
    if (more) more.addEventListener('click', openCustomise);
    if (typeof KanvazCommands !== 'undefined') KanvazCommands.registerCommand('island.textTool', { label: 'Text tool: click the board to place text', run: function() { setTextTool(!textArmed); } });
    if (typeof KanvazCommands !== 'undefined') KanvazCommands.registerCommand('island.customise', { label: 'Edit the island tools', run: openCustomise });
    if (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.whenSettingsLoaded) KanvazUI_Extended.whenSettingsLoaded().then(function() { restoreTray(); applyPosition(); applyCustomisation(); setTimeout(applyCustomisation, 3000); });
    refreshTitles();
    /* Bindings can change in Settings, so titles are refreshed when the tray opens too. */
    onViewChange();
  }

  /* Script is the last thing on the page, so the markup is already there. */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return { setTextTool: setTextTool, isTextArmed: isTextArmed, applyPosition: applyPosition, iconMarkup: function(name) { return CUSTOM_ICONS[name] || CUSTOM_ICONS['command']; }, openCustomise: openCustomise, applyCustomisation: applyCustomisation, setHand: setHand, toggleTray: toggleTray, onViewChange: onViewChange, refreshTitles: refreshTitles, setOpen: setOpen };

})();
