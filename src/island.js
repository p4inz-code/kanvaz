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

    refreshTitles();
    /* Bindings can change in Settings, so titles are refreshed when the tray opens too. */
    onViewChange();
  }

  /* Script is the last thing on the page, so the markup is already there. */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return { setHand: setHand, toggleTray: toggleTray, onViewChange: onViewChange, refreshTitles: refreshTitles, setOpen: setOpen };

})();
