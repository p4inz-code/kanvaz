/* shortcuts.js — keyboard shortcut dispatcher.

   Every key is looked up in the one registry in keymap.js (KanvazKeymap), together with the
   person's own bindings from settings.keybindings. This file decides WHEN a key may fire
   (text field, Map View, Presentation Mode, MoodLock) and holds what each action DOES.
   There is no second list of keys here. Map View and Scratch Board keys still live in
   map-view.js and canvas.js and are not rebindable yet. */

var KanvazShortcuts = (function() {

  var keymap = KanvazKeymap.create({});
  var loadedFrom = null;   /* the settings.keybindings object last loaded */

  function init() {
    document.addEventListener('keydown', function(e) {
      handle(e);
    });
  }

  /* Picks up the person's bindings from settings. The settings screen replaces the object
     when a binding changes, so comparing the reference is enough. */
  function syncKeymap() {
    var s = (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : null;
    var kb = (s && s.keybindings) ? s.keybindings : null;
    if (kb !== loadedFrom) { keymap.load(kb || {}); loadedFrom = kb; }
  }

  /* Input types that don't accept free-text typing: a checkbox, color swatch or range slider
     being focused shouldn't suppress single-key shortcuts the way a real text field should. */
  var NON_TEXT_INPUT_TYPES = ['checkbox', 'radio', 'range', 'color', 'button', 'submit', 'reset', 'file', 'image'];

  function mapActive() {
    return typeof KanvazMapView !== 'undefined' && KanvazMapView.isActive();
  }

  /* True while a draw tool (pen, line, eraser and so on) is armed. The number keys then pick tools,
     and everything else behaves as on the plain board. */
  function scratchActive() {
    return typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.isToolArmed && KanvazScratchBoard.isToolArmed();
  }

  function tabBelongsToFocus() {
    var overlay = document.getElementById('dialog-overlay');
    if (overlay && overlay.classList.contains('visible')) return true;
    var dialogs = document.querySelectorAll('[role="dialog"]:not(#dialog-box)');
    for (var i = 0; i < dialogs.length; i++) {
      if (dialogs[i].getClientRects().length && window.getComputedStyle(dialogs[i]).visibility !== 'hidden') return true;
    }
    return false;
  }

  function search() {
    if (mapActive()) KanvazMapView.showSearchBar();
    else KanvazUI.showSearchBar();
  }

  function nudgeSelected(dx, dy) {
    /* nudge() debounces its own history push, so looping it across a multi-selection still
       gives exactly one undo step per burst of arrow presses. */
    var ids = KanvazCards.getSelectedIds();
    for (var i = 0; i < ids.length; i++) KanvazCards.nudge(ids[i], dx, dy);
  }

  function toggleTheme() {
    if (typeof KanvazUI_Extended === 'undefined') return;
    var s = KanvazUI_Extended.getSettings();
    if (!s) return;
    var nextTheme = s.theme === 'light' ? 'dark' : 'light';
    /* Through setTheme(), which persists and applies via the plugin theme path, so a stale
       plugin theme <style> tag is cleaned up. */
    if (typeof KanvazUI_Extended.setTheme === 'function') {
      KanvazUI_Extended.setTheme(nextTheme);
    } else {
      s.theme = nextTheme;
      document.documentElement.setAttribute('data-theme', nextTheme);
      KanvazBridge.writeSettings(JSON.stringify(s));
    }
    KanvazCanvas.drawGrid();
    KanvazUI.toast('Theme: ' + nextTheme);
  }

  /* What each action does. e.preventDefault() is called only where the old dispatcher did. */
  var RUN = {
    'core.saveBoardAs':  function(e) { e.preventDefault(); KanvazBoards.saveBoardAs(); },
    'core.saveBoard':    function(e) { e.preventDefault(); KanvazBoards.saveBoard(); },
    'core.openBoard':    function(e) { e.preventDefault(); KanvazBoards.openBoard(); },
    'core.search':       function(e) { e.preventDefault(); search(); },
    'core.quickSearch':  function(e) { e.preventDefault(); search(); },
    'core.commandPalette': function(e) {
      e.preventDefault();
      if (typeof KanvazCommands !== 'undefined') KanvazCommands.togglePalette();
    },
    'core.homeScreen': function(e) {
      e.preventDefault();
      if (typeof KanvazBoards !== 'undefined' && KanvazBoards.toggleHomeScreen) KanvazBoards.toggleHomeScreen();
    },
    'core.moodLock': function(e) {
      e.preventDefault();
      if (typeof KanvazApp !== 'undefined' && KanvazApp.toggleMoodLock) KanvazApp.toggleMoodLock();
    },
    'core.topMode': function(e) {
      e.preventDefault();
      if (typeof KanvazApp !== 'undefined' && KanvazApp.toggleTopMode) KanvazApp.toggleTopMode();
    },
    'core.undo':      function(e) { e.preventDefault(); KanvazHistory.undo(); },
    'core.redo':      function(e) { e.preventDefault(); KanvazHistory.redo(); },
    'core.selectAll': function(e) { e.preventDefault(); KanvazCards.selectAll(); },
    'core.group':     function(e) { e.preventDefault(); KanvazCards.groupCards(KanvazCards.getSelectedIds()); },
    'core.ungroup':   function(e) { e.preventDefault(); KanvazCards.ungroupCards(KanvazCards.getSelectedIds()); },
    'core.layers':    function() { if (typeof KanvazSidePanel !== 'undefined') KanvazSidePanel.toggle('layers'); },
    'core.toggleTheme': function() { toggleTheme(); },
    'core.help':      function() { KanvazUI.showShortcuts(); },
    'core.settings':  function() { if (typeof KanvazSidePanel !== 'undefined') KanvazSidePanel.toggle('settings'); },
    'core.sidePanel': function(e) {
      e.preventDefault();
      if (typeof KanvazSidePanel !== 'undefined') KanvazSidePanel.toggle();
    },
    'core.prevSection': function(e) { cycleSection(e, -1); },
    'core.nextSection': function(e) { cycleSection(e, 1); },
    'core.about':     function() { if (typeof KanvazUI_Extended !== 'undefined') KanvazUI_Extended.showAbout(); },
    'core.isolate':   function() { if (typeof KanvazCards !== 'undefined') KanvazCards.toggleIsolate(); },
    'core.mapView': function() {
      /* Leave Scratch first, the way the toolbar's Map button does: Scratch's canvases do not
         belong to Map View's show/hide, so they would sit on top of it. */
      if (typeof KanvazMapView !== 'undefined') KanvazMapView.toggle();
    },
    'core.drawMode': function() {
      if (typeof KanvazScratchBoard !== 'undefined') KanvazScratchBoard.toggleSelectTool();
    },
    'core.focusCanvas': function(e) {
      e.preventDefault();
      var sp = document.getElementById('side-panel');
      if (sp && !document.body.classList.contains('focus-canvas')) document.documentElement.style.setProperty('--sp-w', sp.offsetWidth + 'px');
      document.body.classList.toggle('focus-canvas');
      /* The canvas grows or shrinks once the panels finish sliding. Map View sizes its own grid on a window resize, so tell it too. */
      setTimeout(function() {
        if (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.drawGrid) KanvazCanvas.drawGrid();
        try { window.dispatchEvent(new Event('resize')); } catch (err) { /* ignore */ }
      }, 340);
    },
    'core.handTool': function() {
      if (typeof KanvazIsland !== 'undefined') KanvazIsland.setHand(!KanvazCanvas.isHandTool());
    },
    'core.tools': function() {
      if (typeof KanvazIsland !== 'undefined') KanvazIsland.toggleTray();
    },
    'core.textTool': function() {
      if (typeof KanvazIsland !== 'undefined' && KanvazIsland.setTextTool) KanvazIsland.setTextTool(!KanvazIsland.isTextArmed());
    },
    'core.escape': function() {
      if (typeof KanvazIsland !== 'undefined' && KanvazIsland.isTextArmed && KanvazIsland.isTextArmed()) { KanvazIsland.setTextTool(false); return; }
      if (scratchActive()) KanvazScratchBoard.setTool('select');
      if (typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.clearSelection) KanvazScratchBoard.clearSelection();
      KanvazUI.closeAll();
      KanvazCards.deselectAll();
      if (typeof KanvazCards.isIsolateActive === 'function' && KanvazCards.isIsolateActive()) KanvazCards.toggleIsolate();
    },
    'core.zoomReset':       function(e) { e.preventDefault(); KanvazCanvas.zoomReset(); },
    'core.zoomIn':          function(e) { e.preventDefault(); KanvazCanvas.zoomIn(); },
    'core.zoomOut':         function(e) { e.preventDefault(); KanvazCanvas.zoomOut(); },
    'core.zoomFit':         function(e) { e.preventDefault(); KanvazCanvas.zoomFit(); },
    'core.zoomToSelection': function(e) { e.preventDefault(); KanvazCanvas.zoomToSelection(); },
    'core.deleteSelected':    function(e) {
      e.preventDefault();
      if (typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.hasSelection && KanvazScratchBoard.hasSelection()) { KanvazScratchBoard.deleteSelected(); return; }
      KanvazCards.deleteSelected();
    },
    'core.duplicateSelected': function(e) { e.preventDefault(); KanvazCards.duplicateSelected(); },
    'core.togglePin':         function() { KanvazCards.togglePinSelected(); },
    'core.annotate': function() {
      var sel = KanvazCards.getSelected();
      if (!sel || typeof KanvazAnnotate === 'undefined') return;
      var c = KanvazCards.getAll()[sel];
      /* Only picture and video cards can be annotated. */
      if (c && c.type !== 'note' && c.type !== 'audio' && c.type !== 'color' && c.type !== 'url' && c.type !== 'file' && c.type !== 'text') {
        KanvazAnnotate.activate(sel);
      }
    },
    'core.toggleAnnotations': function() {
      if (typeof KanvazAnnotate === 'undefined') return;
      var ids = KanvazCards.getSelectedIds();
      for (var i = 0; i < ids.length; i++) KanvazAnnotate.toggleVisibility(ids[i]);
    },
    'core.connections': function() {
      var sel = KanvazCards.getSelected();
      if (sel && typeof KanvazInspector !== 'undefined') KanvazInspector.open(sel);
    },
    'core.properties': function() {
      var sel = KanvazCards.getSelected();
      if (sel && typeof KanvazProperties !== 'undefined') KanvazProperties.open(sel);
    },
    'core.nudgeLeft':     function(e) { e.preventDefault(); nudgeSelected(-1, 0); },
    'core.nudgeRight':    function(e) { e.preventDefault(); nudgeSelected(1, 0); },
    'core.nudgeUp':       function(e) { e.preventDefault(); nudgeSelected(0, -1); },
    'core.nudgeDown':     function(e) { e.preventDefault(); nudgeSelected(0, 1); },
    'core.nudgeFarLeft':  function(e) { e.preventDefault(); nudgeSelected(-10, 0); },
    'core.nudgeFarRight': function(e) { e.preventDefault(); nudgeSelected(10, 0); },
    'core.nudgeFarUp':    function(e) { e.preventDefault(); nudgeSelected(0, -10); },
    'core.nudgeFarDown':  function(e) { e.preventDefault(); nudgeSelected(0, 10); },

    'presentation.exit': function() { KanvazApp.togglePresentationMode(); },
    'presentation.prev': function(e) { e.preventDefault(); KanvazApp.presentationStep(-1); },
    'presentation.next': function(e) { e.preventDefault(); KanvazApp.presentationStep(1); },

    'moodlock.exit': function(e) { e.preventDefault(); KanvazApp.toggleMoodLock(); },
    'moodlock.prev': function(e) { e.preventDefault(); if (KanvazApp.moodLockStep) KanvazApp.moodLockStep(-1); },
    'moodlock.next': function(e) { e.preventDefault(); if (KanvazApp.moodLockStep) KanvazApp.moodLockStep(1); },
    'moodlock.zoomReset': function(e) { e.preventDefault(); KanvazCanvas.zoomReset(); },
    'moodlock.zoomFit':   function(e) { e.preventDefault(); KanvazCanvas.zoomFit(); },
    'moodlock.zoomIn':    function(e) { e.preventDefault(); KanvazCanvas.zoomIn(); },
    'moodlock.zoomOut':   function(e) { e.preventDefault(); KanvazCanvas.zoomOut(); }
  };

  function cycleSection(e, dir) {
    /* PageUp/PageDown still scroll normally when the panel is closed. */
    if (typeof KanvazSidePanel !== 'undefined' && KanvazSidePanel.isOpen()) {
      e.preventDefault();
      KanvazSidePanel.cycleSection(dir);
    }
  }

  /* View bookmarks: 1..9 recall, Ctrl+1..9 save. One action per slot in the registry. */
  for (var slot = 1; slot <= 9; slot++) {
    (function(n) {
      RUN['core.bookmarkRecall' + n] = function(e) {
        /* Scratch Board owns the number keys while it is active (they pick its tools). */
        if (scratchActive()) return;
        e.preventDefault();
        KanvazCanvas.recallViewBookmark(String(n));
      };
      RUN['core.bookmarkSave' + n] = function(e) {
        if (scratchActive()) return;
        e.preventDefault();
        KanvazCanvas.saveViewBookmark(String(n));
      };
    })(slot);
  }

  function handle(e) {
    syncKeymap();

    var activeEl = document.activeElement;
    var tag      = activeEl && activeEl.tagName;
    var isTextInput = tag === 'INPUT' && NON_TEXT_INPUT_TYPES.indexOf(activeEl.type) === -1;
    /* A focused <select> counts as a text field too, so ArrowUp/Down cycle its options instead
       of nudging a card hidden behind the panel. */
    /* A read-only box cannot be typed in (a frame label or text card before a double-click), so keys are shortcuts there:
       Delete on a selected frame deletes the frame. */
    var readOnlyBox = !!(activeEl && activeEl.readOnly);
    var inText = (((tag === 'TEXTAREA' || isTextInput) && !readOnlyBox) || tag === 'SELECT' || !!(activeEl && activeEl.classList && activeEl.classList.contains('kz-dd')));
    /* Rich text notes and any other editable surface are text boxes too (the Settings window opened while typing an s). Also
       true while an input method is composing, and when the key was aimed at an editable element that is not the focused one. */
    if (!inText && ((activeEl && activeEl.isContentEditable) || (e.target && e.target.isContentEditable) || e.isComposing || e.keyCode === 229)) inText = true;

    var app = typeof KanvazApp !== 'undefined' ? KanvazApp : null;
    var presenting = !!(app && app.isPresentationModeActive && app.isPresentationModeActive());
    var moodLock   = !!(app && app.isMoodLockActive && app.isMoodLockActive());

    /* Presentation Mode and MoodLock are read-only. Only their own actions run (plus leaving
       MoodLock with its toggle key), and every other key is ignored. A single allowlist is far
       easier to trust than gating each editing shortcut. */
    if (presenting || moodLock) {
      var modeScope = presenting ? 'presentation' : 'moodlock';
      var mid = keymap.resolve(e, { presentation: presenting, moodlock: moodLock && !presenting, inText: false });
      var ma = mid ? KanvazKeymap.getAction(mid) : null;
      if (ma && (ma.scope === modeScope || (moodLock && mid === 'core.moodLock'))) {
        RUN[mid](e);
        return;
      }
      if (moodLock && e.key === 'Tab') e.preventDefault();
      return;
    }

    /* Tab moves the focus, not the panels, while a dialog or window is open. Without this nobody could Tab between the buttons
       of a dialog or through Settings. */
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey && tabBelongsToFocus()) return;

    var mapIsActive = mapActive();
    var hasSelection = !!(typeof KanvazCards !== 'undefined' && KanvazCards.getSelected());
    var id = keymap.resolve(e, { inText: inText, map: mapIsActive, hasSelection: hasSelection });
    /* A selected stroke only enables Delete (whatever it is bound to), not the other card keys. */
    if (!id && !hasSelection && typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.hasSelection && KanvazScratchBoard.hasSelection()) {
      var strokeId = keymap.resolve(e, { inText: inText, map: mapIsActive, hasSelection: true });
      if (strokeId === 'core.deleteSelected') id = strokeId;
    }

    /* Ctrl+D inside a note or any card's text box duplicates that card (typing never uses
       Ctrl+D, and clicking a text card puts the cursor in it, so this must work while typing). */
    if (!id && inText && activeEl && activeEl.closest && KanvazKeymap.matches(e, keymap.binding('core.duplicateSelected'))) {
      var host = activeEl.closest('.card');
      if (host && host.id && typeof KanvazCards !== 'undefined' && KanvazCards.getAll()[host.id]) {
        e.preventDefault();
        KanvazCards.duplicateCard(host.id);
        return;
      }
    }

    if (id && RUN[id]) {
      RUN[id](e);
      return;
    }

    /* Map View owns the keys nothing above claimed. */
    if (!inText && mapIsActive) KanvazMapView.handleKey(e);
  }

  /* ── For the help screen, the Command Palette and Settings ── */

  function labelFor(id) {
    syncKeymap();
    return prettyBinding(keymap.binding(id));
  }

  /* "Ctrl+Shift+S" stays as is; the arrow keys and Escape get the short names people expect. */
  function prettyBinding(b) {
    if (!b) return '';
    return b.replace(/Arrow(Left|Right|Up|Down)/g, '$1').replace(/Escape/g, 'Esc');
  }

  function getKeymap() {
    syncKeymap();
    return keymap;
  }

  return { init: init, labelFor: labelFor, prettyBinding: prettyBinding, getKeymap: getKeymap };

})();
