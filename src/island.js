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
  }

  /* Map View has no draw layer, so the tray goes away there and comes back on the board. */
  function onViewChange() {
    if (!island) return;
    var inMap = typeof KanvazMapView !== 'undefined' && KanvazMapView.isActive && KanvazMapView.isActive();
    island.classList.toggle('island-map', !!inMap);
    if (inMap) island.classList.remove('open');
    else island.classList.toggle('open', open);
  }

  function setHand(on) {
    KanvazCanvas.setHandTool(on);
    var b = el('island-hand');
    if (b) b.classList.toggle('scratch-tool-active', !!on);
    if (on && typeof KanvazScratchBoard !== 'undefined') KanvazScratchBoard.setTool('select');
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
    ['scratch-tool-select', 'Select'], ['island-hand', 'Hand'], ['island-note', 'New note'], ['island-frame', 'Frame'],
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
        btn.textContent = cmd.label.length > 9 ? cmd.label.slice(0, 8) + '.' : cmd.label;
        btn.title = cmd.label;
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

  function init() {
    island = el('island');
    if (!island) return;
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
    if (typeof KanvazCommands !== 'undefined') KanvazCommands.registerCommand('island.customise', { label: 'Edit the island tools', run: openCustomise });
    if (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.whenSettingsLoaded) KanvazUI_Extended.whenSettingsLoaded().then(function() { applyCustomisation(); setTimeout(applyCustomisation, 3000); });
    refreshTitles();
    /* Bindings can change in Settings, so titles are refreshed when the tray opens too. */
    onViewChange();
  }

  /* Script is the last thing on the page, so the markup is already there. */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return { openCustomise: openCustomise, applyCustomisation: applyCustomisation, setHand: setHand, toggleTray: toggleTray, onViewChange: onViewChange, refreshTitles: refreshTitles, setOpen: setOpen };

})();
