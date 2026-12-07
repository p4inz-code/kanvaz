/* keymap.js — the one registry of keyboard actions, plus the matcher (issue 31).

   One action list, one default per action, one live binding per action. The
   dispatcher, the help overlay, the Command Palette and Settings are meant to
   read THIS and nothing else, so a rebind can never leave a stale label
   behind. This file is pure: no DOM access, no Kanvaz globals. test/keymap-test.js
   loads it directly. Dual export at the bottom, same pattern as crop-utils.js.

   Status: the engine and the registry for the Board View actions (what
   shortcuts.js dispatches today). The dispatcher still uses its own if-chain.
   Rewiring it, the Map View / Scratch / Presentation / MoodLock keys and the
   Settings editor are the next steps in docs/KEYBINDINGS_PLAN.md.

   A binding is one canonical string: Ctrl, Alt, Shift, then the key, joined by
   "+", for example "Ctrl+Shift+S". Ctrl means Cmd on macOS, as everywhere else
   in the app. */

var KanvazKeymap = (function() {

  /* Keys written by name. Anything else is a single character. */
  var NAMED = ['Escape', 'Delete', 'Backspace', 'Insert', 'PageUp', 'PageDown',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter',
    'Tab', 'Space', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'];
  var MODIFIER_KEYS = ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS'];
  /* Keys that are the same physical key with or without Shift. */
  var KEY_ALIAS = { '+': '=', '_': '-' };

  /* Scopes decide when an action can fire and which actions may not share a
     binding. always: fires even inside a text field. global: Board and Map.
     board: Board View canvas only. card: Board View with a card selected.
     map, scratch, presentation, moodlock: those modes only. */
  var SCOPES = ['always', 'global', 'board', 'card', 'map', 'scratch', 'presentation', 'moodlock'];
  var OVERLAP = {
    always:       SCOPES,
    global:       ['always', 'global', 'board', 'card', 'map', 'scratch', 'presentation', 'moodlock'],
    board:        ['always', 'global', 'board', 'card'],
    card:         ['always', 'global', 'board', 'card'],
    map:          ['always', 'global', 'map'],
    scratch:      ['always', 'global', 'scratch'],
    presentation: ['always', 'presentation'],
    moodlock:     ['always', 'moodlock']
  };

  function isLetter(k) { return k.length === 1 && k.toLowerCase() !== k.toUpperCase(); }
  function isDigit(k)  { return k.length === 1 && k >= '0' && k <= '9'; }
  function isSymbol(k) { return k.length === 1 && !isLetter(k) && !isDigit(k); }

  /* Lower-cased, alias-resolved key used for comparison. */
  function normKey(k) {
    if (k == null) return '';
    if (k === ' ') return 'space';
    if (KEY_ALIAS[k]) k = KEY_ALIAS[k];
    return String(k).toLowerCase();
  }

  /* "Ctrl+Shift+S" -> { ctrl, alt, shift, key } or null when malformed. A
     symbol key (?, /, =, -) does not demand Shift, because the layout decides
     whether Shift is needed to type it. */
  function parse(binding) {
    if (typeof binding !== 'string' || !binding) return null;
    var parts = binding.split('+');
    /* A literal "+" key ends the string: "Shift++" or "+". */
    if (binding === '+') parts = ['+'];
    else if (/\+\+$/.test(binding)) { parts = binding.slice(0, -2).split('+'); parts.push('+'); }
    var out = { ctrl: false, alt: false, shift: false, key: '' };
    for (var i = 0; i < parts.length - 1; i++) {
      var m = parts[i];
      if (m === 'Ctrl') out.ctrl = true;
      else if (m === 'Alt') out.alt = true;
      else if (m === 'Shift') out.shift = true;
      else return null;
    }
    var key = parts[parts.length - 1];
    if (key === 'Space' || key === ' ') key = 'Space';
    if (!key) return null;
    if (key.length > 1 && NAMED.indexOf(key) === -1) return null;
    if (MODIFIER_KEYS.indexOf(key) !== -1) return null;
    if (KEY_ALIAS[key]) key = KEY_ALIAS[key];
    out.key = key.length === 1 ? key.toUpperCase() : key;
    if (isSymbol(out.key)) out.shift = false;
    return out;
  }

  function format(p) {
    if (!p) return '';
    var s = '';
    if (p.ctrl) s += 'Ctrl+';
    if (p.alt) s += 'Alt+';
    if (p.shift) s += 'Shift+';
    return s + p.key;
  }

  /* Canonical form of a binding string, or null. */
  function canonical(binding) {
    var p = parse(binding);
    return p ? format(p) : null;
  }

  /* The binding a keydown event represents, for capture mode in Settings.
     Modifier-only presses return null. */
  function fromEvent(e) {
    if (!e || MODIFIER_KEYS.indexOf(e.key) !== -1 || !e.key) return null;
    var key = e.key === ' ' ? 'Space' : e.key;
    var p = {
      ctrl: !!(e.ctrlKey || e.metaKey),
      alt: !!e.altKey,
      shift: !!e.shiftKey,
      key: ''
    };
    if (KEY_ALIAS[key]) key = KEY_ALIAS[key];
    p.key = key.length === 1 ? key.toUpperCase() : key;
    if (isSymbol(p.key)) p.shift = false;
    /* Check it parses back, so an odd key never produces a dead binding. */
    return canonical(format(p));
  }

  /* Does this keydown event match this binding? Compares the real modifier
     booleans and the lower-cased key, so Caps Lock cannot break a binding. */
  function matches(e, binding) {
    var p = typeof binding === 'string' ? parse(binding) : binding;
    if (!p || !e) return false;
    var ctrl = !!(e.ctrlKey || e.metaKey);
    if (ctrl !== p.ctrl) return false;
    if (!!e.altKey !== p.alt) return false;
    if (!isSymbol(p.key) && !!e.shiftKey !== p.shift) return false;
    var evKey = e.key === ' ' ? 'space' : normKey(e.key);
    return evKey === normKey(p.key);
  }

  /* ── The registry ── */

  var ACTIONS = [];
  function add(id, label, group, scope, def, extra) {
    var a = { id: id, label: label, group: group, scope: scope, def: def, aliases: [], repeat: false };
    if (extra) { for (var k in extra) a[k] = extra[k]; }
    ACTIONS.push(a);
  }

  /* File */
  add('core.saveBoard',   'Save board',          'File', 'always', 'Ctrl+S');
  add('core.saveBoardAs', 'Save board as',       'File', 'always', 'Ctrl+Shift+S');
  add('core.openBoard',   'Open board',          'File', 'always', 'Ctrl+O');
  add('core.search',      'Search',              'File', 'always', 'Ctrl+F');
  add('core.quickSearch', 'Quick search',        'File', 'global', '/');
  add('core.commandPalette', 'Command Palette',  'File', 'always', 'Ctrl+K');
  add('core.homeScreen',  'Home Screen',         'File', 'always', 'Ctrl+H');

  /* View */
  add('core.undo',        'Undo',                'View', 'global', 'Ctrl+Z');
  add('core.redo',        'Redo',                'View', 'global', 'Ctrl+Y', { aliases: ['Ctrl+Shift+Z'] });
  add('core.selectAll',   'Select all',          'View', 'global', 'Ctrl+A');
  add('core.group',       'Group',               'View', 'global', 'Ctrl+G');
  add('core.ungroup',     'Ungroup',             'View', 'global', 'Ctrl+Shift+G');
  add('core.layers',      'Layers panel',        'View', 'global', 'Shift+L');
  add('core.toggleTheme', 'Toggle theme',        'View', 'global', 'L');
  add('core.help',        'Keyboard shortcuts',  'View', 'global', '?');
  add('core.settings',    'Settings',            'View', 'global', 'S');
  add('core.sidePanel',   'Hide or show the side panel', 'View', 'global', '`', { aliases: ['Insert'] });
  add('core.prevSection', 'Previous panel section',   'View', 'global', 'PageUp');
  add('core.nextSection', 'Next panel section',       'View', 'global', 'PageDown');
  add('core.about',       'About',               'View', 'global', 'I');
  add('core.isolate',     'Isolate selection',   'View', 'global', 'Shift+I');
  add('core.mapView',     'Map View',            'View', 'global', 'M');
  add('core.moodLock',    'MoodLock',            'View', 'always', 'Ctrl+Shift+L');
  add('core.topMode',     'Top Mode',            'View', 'always', 'Ctrl+Shift+T');
  add('core.escape',      'Deselect and close',  'View', 'board',  'Escape');

  /* Camera (Board View canvas) */
  add('core.zoomReset',   'Reset zoom',          'Camera', 'board', '0');
  add('core.zoomIn',      'Zoom in',             'Camera', 'board', '=');
  add('core.zoomOut',     'Zoom out',            'Camera', 'board', '-');
  add('core.zoomFit',     'Fit all',             'Camera', 'board', 'F');
  add('core.zoomToSelection', 'Zoom to selection', 'Camera', 'board', 'Shift+F');

  /* View bookmarks: Ctrl+1..9 saves, 1..9 recalls */
  for (var n = 1; n <= 9; n++) {
    add('core.bookmarkRecall' + n, 'Go to view ' + n,   'Bookmarks', 'board', String(n));
    add('core.bookmarkSave' + n,   'Save view ' + n,    'Bookmarks', 'board', 'Ctrl+' + n);
  }

  /* Cards (need a selection) */
  add('core.deleteSelected',    'Delete',               'Cards', 'card', 'Delete', { aliases: ['Backspace'] });
  add('core.duplicateSelected', 'Duplicate',            'Cards', 'card', 'Ctrl+D');
  add('core.togglePin',         'Pin or unpin',         'Cards', 'card', 'P');
  add('core.annotate',          'Annotate',             'Cards', 'card', 'A');
  add('core.toggleAnnotations', 'Hide or show annotations', 'Cards', 'card', 'H');
  add('core.connections',       'Connections',          'Cards', 'card', 'C');
  add('core.properties',        'Properties',           'Cards', 'card', 'E');

  /* Nudge: eight separate actions so every key stays rebindable. Only these repeat. */
  var DIRS = [['Left', 'ArrowLeft'], ['Right', 'ArrowRight'], ['Up', 'ArrowUp'], ['Down', 'ArrowDown']];
  for (var d = 0; d < DIRS.length; d++) {
    add('core.nudge' + DIRS[d][0],     'Nudge ' + DIRS[d][0].toLowerCase() + ' 1 px',   'Nudge', 'card', DIRS[d][1],            { repeat: true });
    add('core.nudgeFar' + DIRS[d][0],  'Nudge ' + DIRS[d][0].toLowerCase() + ' 10 px',  'Nudge', 'card', 'Shift+' + DIRS[d][1], { repeat: true });
  }

  /* Box-select mode (Board View) and Map View keys. */
  add('core.marquee', 'Box-select mode', 'View', 'board', 'V');
  add('core.drawMode', 'Draw: arm the pen, or go back to Select', 'View', 'board', 'D');
  add('core.focusCanvas', 'Hide or show every panel (focus the canvas)', 'View', 'global', 'Tab');
  add('core.handTool', 'Hand tool: drag to pan', 'View', 'board', 'Shift+H');
  add('core.tools', 'Show or hide the tool tray', 'View', 'global', 'T');
  add('core.textTool', 'Text tool: click the board to place text', 'View', 'board', 'X');
  add('map.escape',          'Close search, clear selection, cancel a wire', 'Map View', 'map', 'Escape');
  add('map.resetView',       'Reset view',                'Map View', 'map', '0');
  add('map.inspector',       'Open connections',          'Map View', 'map', 'C');
  add('map.fitSelection',    'Fit selection',             'Map View', 'map', 'Shift+F');
  add('map.fitAll',          'Fit all',                   'Map View', 'map', 'F');
  add('map.cluster',         'Group by tag',              'Map View', 'map', 'G');
  add('map.deleteConnections', 'Remove the selected node connections', 'Map View', 'map', 'Delete');

  /* Scratch Board: V flips between Select and the last drawing tool, 1 to 8 pick a tool (8 cycles Triangle, Diamond, Star). */
  add('scratch.select', 'Back to the Select tool', 'Drawing', 'scratch', 'V');
  var SCRATCH_TOOLS = ['Pen', 'Highlighter', 'Line', 'Arrow', 'Rectangle', 'Ellipse', 'Eraser', 'Shapes: Triangle, Diamond, Star (press again to cycle)'];
  for (var s = 0; s < SCRATCH_TOOLS.length; s++) add('scratch.tool' + (s + 1), SCRATCH_TOOLS[s], 'Drawing', 'scratch', String(s + 1));

  /* Presentation Mode: read-only, so only the way out and stepping between cards. */
  add('presentation.exit', 'Leave Presentation Mode', 'Presentation', 'presentation', 'Escape');
  add('presentation.prev', 'Previous card',           'Presentation', 'presentation', 'ArrowLeft');
  add('presentation.next', 'Next card',               'Presentation', 'presentation', 'ArrowRight');

  /* MoodLock: the way out (Ctrl+Shift+L, core.moodLock, also leaves), stepping, and the camera. */
  add('moodlock.exit',      'Leave MoodLock',        'MoodLock', 'moodlock', 'Escape');
  add('moodlock.prev',      'Previous reference',    'MoodLock', 'moodlock', 'ArrowLeft');
  add('moodlock.next',      'Next reference',        'MoodLock', 'moodlock', 'ArrowRight');
  add('moodlock.zoomReset', 'Reset zoom',            'MoodLock', 'moodlock', '0');
  add('moodlock.zoomFit',   'Fit',                   'MoodLock', 'moodlock', 'F');
  add('moodlock.zoomIn',    'Zoom in',               'MoodLock', 'moodlock', '=');
  add('moodlock.zoomOut',   'Zoom out',              'MoodLock', 'moodlock', '-');

  var BY_ID = {};
  for (var i = 0; i < ACTIONS.length; i++) {
    ACTIONS[i].def = canonical(ACTIONS[i].def);
    for (var j = 0; j < ACTIONS[i].aliases.length; j++) ACTIONS[i].aliases[j] = canonical(ACTIONS[i].aliases[j]);
    BY_ID[ACTIONS[i].id] = ACTIONS[i];
  }

  function overlaps(a, b) { return OVERLAP[a] && OVERLAP[a].indexOf(b) !== -1; }

  /* Pairs of actions whose DEFAULT bindings collide in overlapping scopes.
     Must be empty: the test suite enforces it. */
  function defaultConflicts(actions) {
    actions = actions || ACTIONS;
    var out = [];
    for (var x = 0; x < actions.length; x++) {
      for (var y = x + 1; y < actions.length; y++) {
        var A = actions[x], B = actions[y];
        var keysA = [A.def].concat(A.aliases), keysB = [B.def].concat(B.aliases);
        for (var p = 0; p < keysA.length; p++) {
          if (keysB.indexOf(keysA[p]) !== -1 && overlaps(A.scope, B.scope)) out.push([A.id, B.id, keysA[p]]);
        }
      }
    }
    return out;
  }

  /* ── A live keymap: defaults plus the person's overrides ── */

  function create(overrides, actions) {
    actions = actions || ACTIONS;
    var byId = {};
    for (var i = 0; i < actions.length; i++) byId[actions[i].id] = actions[i];
    var live = {};   /* id -> canonical binding, only where it differs from the default */

    function binding(id) {
      var a = byId[id];
      if (!a) return null;
      return live[id] || a.def;
    }

    /* Actions in an overlapping scope already using `b`, other than `id`. */
    function conflictsFor(id, b) {
      var a = byId[id], hits = [];
      if (!a || !b) return hits;
      for (var k = 0; k < actions.length; k++) {
        var o = actions[k];
        if (o.id === id) continue;
        var keys = [binding(o.id)].concat(o.aliases);
        if (keys.indexOf(b) !== -1 && overlaps(a.scope, o.scope)) hits.push(o.id);
      }
      return hits;
    }

    /* Cross-scope shares are a warning, not a block (F fits in Board and Map). The
       overlap table above already allows disjoint scopes to share a key silently. */
    function setBinding(id, text) {
      var a = byId[id];
      if (!a) return { ok: false, error: 'unknown action' };
      var b = canonical(text);
      if (!b) return { ok: false, error: 'not a valid key combination' };
      var hits = conflictsFor(id, b);
      if (hits.length) return { ok: false, error: 'already used by ' + byId[hits[0]].label, conflict: hits[0] };
      if (b === a.def) delete live[id]; else live[id] = b;
      return { ok: true, binding: b };
    }

    function reset(id) { delete live[id]; }
    function resetAll() { live = {}; }

    /* Load saved overrides defensively: unknown ids, malformed bindings and
       overrides that would collide are dropped, never repaired. */
    function load(saved) {
      live = {};
      if (!saved || typeof saved !== 'object') return;
      for (var id in saved) {
        if (!Object.prototype.hasOwnProperty.call(saved, id)) continue;
        if (!byId[id] || typeof saved[id] !== 'string') continue;
        setBinding(id, saved[id]);
      }
    }

    function exportOverrides() {
      var o = {};
      for (var id in live) o[id] = live[id];
      return o;
    }

    /* Label for the help overlay and Command Palette. macLabels shows Cmd. */
    function label(id, macLabels) {
      var b = binding(id);
      if (!b) return '';
      return macLabels ? b.replace(/Ctrl/g, 'Cmd') : b;
    }

    /* Which action does this keydown trigger, given the current situation?
       state: { inText, map, scratch, presentation, moodlock, hasSelection }.
       Returns the action id or null. Key repeat only counts for nudge. */
    function resolve(e, state) {
      state = state || {};
      for (var k = 0; k < actions.length; k++) {
        var a = actions[k];
        if (e.repeat && !a.repeat) continue;
        if (!scopeActive(a.scope, state)) continue;
        var keys = [binding(a.id)].concat(a.aliases);
        for (var q = 0; q < keys.length; q++) {
          if (matches(e, keys[q])) return a.id;
        }
      }
      return null;
    }

    load(overrides);
    return {
      binding: binding,
      setBinding: setBinding,
      conflictsFor: conflictsFor,
      reset: reset,
      resetAll: resetAll,
      load: load,
      overrides: exportOverrides,
      label: label,
      resolve: resolve,
      isDefault: function(id) { return !live[id]; }
    };
  }

  /* The text-field guard wins over every bare-key action: only 'always' fires
     while typing. Modes other than Board View only see their own scope. */
  function scopeActive(scope, st) {
    if (scope === 'always') return true;
    if (st.inText) return false;
    if (st.presentation) return scope === 'presentation';
    if (st.moodlock) return scope === 'moodlock';
    if (scope === 'presentation' || scope === 'moodlock') return false;
    if (scope === 'map') return !!st.map;
    if (scope === 'scratch') return !!st.scratch;
    if (st.map) return scope === 'global';
    if (scope === 'global') return true;
    if (scope === 'board') return !st.scratch || false;
    if (scope === 'card') return !!st.hasSelection && !st.scratch;
    return false;
  }

  return {
    SCOPES: SCOPES,
    actions: function() { return ACTIONS.slice(); },
    getAction: function(id) { return BY_ID[id] || null; },
    parse: parse,
    format: format,
    canonical: canonical,
    fromEvent: fromEvent,
    matches: matches,
    defaultConflicts: defaultConflicts,
    create: create
  };

})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazKeymap;
