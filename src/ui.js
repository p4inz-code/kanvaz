/* ui.js — minimap, settings panel, about screen, shortcuts overlay, first run */

var KanvazUI_Extended = (function() {

  /* ── Minimap ── */

  var minimapEl  = null;
  var minimapCtx = null;
  var minimapRAF = null;
  var MMAP_W = 120;
  var MMAP_H = 80;

  function initMinimap() {
    var wrap = document.createElement('div');
    wrap.id = 'minimap-wrap';
    wrap.style.cssText = [
      'position:fixed',
      'bottom:34px',
      'right:12px',
      'width:' + MMAP_W + 'px',
      'height:' + MMAP_H + 'px',
      'background:var(--color-surface)',
      'border:1px solid var(--color-border)',
      'border-radius:6px',
      'overflow:hidden',
      'z-index:500',
      'opacity:0.85',
      'cursor:pointer'
    ].join(';');

    var cvs = document.createElement('canvas');
    cvs.width  = MMAP_W;
    cvs.height = MMAP_H;
    cvs.style.cssText = 'display:block;width:100%;height:100%;';
    wrap.appendChild(cvs);

    document.body.appendChild(wrap);
    minimapEl  = cvs;
    minimapCtx = cvs.getContext('2d');

    /* Click minimap to pan canvas there */
    wrap.addEventListener('mousedown', function(e) {
      e.stopPropagation();
      var rect  = wrap.getBoundingClientRect();
      var mx    = (e.clientX - rect.left) / MMAP_W;
      var my    = (e.clientY - rect.top)  / MMAP_H;
      var vp    = KanvazCanvas.getViewport();
      var WORLD = computeWorld();
      /* vp.width/height are screen-space pixels; the on-canvas viewport
         is that divided by the current zoom (see drawMinimap()'s own
         vw/vh below, which does the same division). Skipping /vp.scale
         here made minimap click-to-pan only line up at exactly 100%
         zoom and drift further off the more zoomed in/out the canvas was. */
      var scale = vp.scale || 1;
      var wx    = mx * WORLD - (vp.width  / scale) / 2;
      var wy    = my * WORLD - (vp.height / scale) / 2;
      /* Audit fix: wx/wy are WORLD coordinates but panTo() takes
         screen-space translation (tx/ty) — the same relationship
         world-to-screen uses everywhere else (map-view.js's own
         click-to-center does `vpW/2 - cx*cScale`, i.e. multiplies by
         scale). Missing that *scale here meant the previous fix above
         (dividing the viewport size by scale) only solved half the
         problem — clicks still landed increasingly far from the actual
         target the further zoom was from 100%. */
      KanvazCanvas.panTo(-wx * scale, -wy * scale);
    });

    startMinimapLoop();
  }

  function startMinimapLoop() {
    function tick() {
      var wrap = document.getElementById('minimap-wrap');
      if (wrap && wrap.style.display !== 'none') {
        drawMinimap();
      }
      minimapRAF = requestAnimationFrame(tick);
    }
    minimapRAF = requestAnimationFrame(tick);
  }

  function computeWorld() {
    var cards = KanvazCards.getAll();
    var ids = Object.keys(cards);
    if (!ids.length) return 4000;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < ids.length; i++) {
      var c = cards[ids[i]];
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x + c.w > maxX) maxX = c.x + c.w;
      if (c.y + c.h > maxY) maxY = c.y + c.h;
    }
    var vp = KanvazCanvas.getViewport();
    var worldW = Math.max(maxX - minX, vp.width  / (vp.scale || 1)) * 1.3;
    var worldH = Math.max(maxY - minY, vp.height / (vp.scale || 1)) * 1.3;
    return Math.max(worldW, worldH, 1000);
  }

  function drawMinimap() {
    if (!minimapCtx) return;
    var ctx   = minimapCtx;
    var vp    = KanvazCanvas.getViewport();
    var cards = KanvazCards.getAll();
    var WORLD = computeWorld();
    var sx    = MMAP_W / WORLD;
    var sy    = MMAP_H / WORLD;

    ctx.clearRect(0, 0, MMAP_W, MMAP_H);

    /* Cards */
    for (var id in cards) {
      var c = cards[id];
      var color = c.type === 'note'  ? '#4CAF82'
                : c.type === 'video' ? '#F0A500'
                : c.type === 'gif'   ? '#4A9EFF'
                : '#DCDCE8';
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(
        (c.x / WORLD) * MMAP_W,
        (c.y / WORLD) * MMAP_H,
        Math.max(2, (c.w / WORLD) * MMAP_W),
        Math.max(2, (c.h / WORLD) * MMAP_H)
      );
    }

    ctx.globalAlpha = 1;

    /* Viewport indicator */
    var vx = (-vp.tx / vp.scale / WORLD) * MMAP_W;
    var vy = (-vp.ty / vp.scale / WORLD) * MMAP_H;
    var vw = (vp.width  / vp.scale / WORLD) * MMAP_W;
    var vh = (vp.height / vp.scale / WORLD) * MMAP_H;

    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim() || '#4A9EFF';
    ctx.lineWidth   = 1;
    ctx.strokeRect(vx, vy, vw, vh);
  }

  /* ── Settings panel ── */

  var lastSettingsContainer = null;
  var currentPluginsListEl = null;

  var SETTINGS_VERSION = 5;

  var SETTINGS_DEFAULTS = {
    _version:         SETTINGS_VERSION,
    theme:            'dark',
    autosaveInterval: 30,
    showMinimap:      true,
    cardShadows:      true,
    /* Issue 24 — image cards are the one type whose title bar and border
       are pure chrome on most boards (a wall of pictures), so this hides
       both on image/GIF cards only and leaves every other type alone.
       Applied as injected CSS in applySettings(), never by rebuilding
       cards, so flipping it takes effect on every open board at once. */
    hideImageChrome:  false,
    /* 9.9.0 — corner shape for every card frame. 'soft' is the default
       for a fresh install; every existing settings.json gets pinned to
       'round' by the v4 to v5 migration below, so an update never moves
       a single corner on a board someone already has. */
    cardCorners:      'soft',
    /* 9.9.0 — the border around image and GIF cards. 'hairline' is what
       every card has today, 'none' and 'accent' are the new choices.
       Painted as a border, never an outline, so a card never moves. */
    imageBorder:      'hairline',
    /* 9.9.0: the person's own key bindings, id to combination, only where they differ from the
       default. Read by shortcuts.js through KanvazKeymap. */
    keybindings:      {},
    dotGridVisible:   true,
    /* 9.9.0: '' means automatic. A hex colour overrides the grid lines and the canvas background. */
    gridColor:        '',
    canvasBgColor:    '',
    /* 'reference' (default, general-purpose moodboard grid) | '3d'
       (colored X/Y origin axis lines, like a 3D modeling app's ground
       plane) | 'gamedev' (uniform single-weight tile grid, no major/
       minor blending — sprite/tilemap alignment). Direct request:
       "3 types of grid... 3d, game dev and reference normal one." */
    gridStyle:        'reference',
    openOnStartup:    true,
    confirmDelete:    false,
    defaultCardW:     600,
    animationsOn:     true,
    /* v6.3.0: default flipped to true — see the v2->v3 settings
       migration below for why existing users' saved settings get this
       too, not just fresh installs. */
    alwaysOnTop:      true,
    smartFolders:     [],
    /* v6.3.0 — Smart Search: lemmatized/fuzzy text matching (wink-nlp,
       pure JS, on-device, no data leaves the machine). Defaults OFF —
       deliberately opt-in, not opt-out, since this is the one feature
       in this whole app that loads a ~4MB language model into memory;
       someone who never asked for it shouldn't pay that cost by
       default. Also the explicit "AI off switch" the user asked for —
       leave this false and nothing NLP-related ever loads, full stop. */
    smartSearchEnabled: false,
    /* 'auto': a trackpad two-finger scroll pans and a pinch or mouse wheel zooms. 'zoom': every scroll zooms (the old behaviour). */
    scrollGesture:    'auto',
    /* Issue 43: how fast Ctrl+middle-drag zooms, as a multiple of one wheel notch per 100 px. */
    dragZoomSpeed:    5,
    /* Issue 43: how fast Ctrl+scroll wheel zooms, as a multiple of the old fine step. */
    wheelZoomSpeed:   3,
    /* Beta lab issue 2: 'shrink' (the card shrinks to the cropped part at the same scale) or 'keep' (the card keeps its size). */
    cropMode:         'shrink',
    /* 9.9.0: default island tools the person hid (button ids) and up to four command ids they added. */
    islandHidden:     [],
    islandCustom:     [],
    /* 9.9.2: where the island sits: top, bottom, left, right, or free (dragged by its grip; islandFree holds the spot as fractions of the board). */
    islandPos:        'top',
    /* 9.9.2: app-wide high contrast, in Appearance. */
    highContrast:     false,
    /* 9.9.2: the to-do list pinned to a corner of the board (Settings, Appearance, Task corner). */
    taskWidget:       { show: false, corner: 'br', size: 'm', which: 'open', max: 5 },
    islandFree:       null,
    doubleClickCreatesNote: false,
    leftDragPan:      true,
    /* Issue 27 — for drawing tablets, whose pen button sends
       middle-click but which have no scroll wheel at all. Ctrl/Cmd +
       middle-drag zooms unconditionally (the Blender gesture). This
       optional one also makes Ctrl/Cmd + LEFT-drag zoom, for pens that
       cannot send a middle click. Off by default, deliberately: that
       same gesture is box-select today, and the marquee keeps its own
       V mode either way. */
    ctrlDragZoom:     false,
    autoHideChrome:   false,
    /* 9.9.2 (issue 44): true removes the title bar. Its buttons move to the foot of the side rail and a thin strip stays so the window can still be dragged. */
    titleBarRemoved:  false,
    /* 9.9.2 personalisation: all applied live by appearance.js. '' means follow the theme or the system. */
    accentColor:      '',
    /* 9.9.2: Home greets you only the first time it is shown. */
    homeGreeted:      false,
    /* 9.9.2 right-click menu: 'radial' or 'list', one of four designs, size, flick to pick, saved wheels (null = defaults), openers */
    contextStyle:     'radial',
    radialDesign:     'pie',
    radialSize:       100,
    radialFlick:      true,
    radialWheels:     null,
    radialOpeners:    { Actions: 'Right', Arrange: 'Off', Style: 'Off' },
    /* 9.9.2 pen and touch */
    penSuggest:       true,
    penTabletMode:    false,
    touchGestures:    true,
    pinchZoom:        true,
    twoFingerTapUndo: true,
    longPressMenu:    'normal',
    penPressure:      true,
    pressureCurve:    'even',
    penSideButton:    'rightclick',
    eraserEnd:        true,
    density:          'comfortable',
    textSize:         100,
    uiFont:           '',
    cardFont:         '',
    monoFont:         '',
    customFonts:      [],
    panelBg:          { mode: 'none', file: '', ext: '', fit: 'cover', posX: 50, posY: 50, dim: 30, blur: 0, tint: 60, still: false },
    gridSnapEnabled:  false,
    gridSnapIncrement: 'minor',
    devShowFPS:       false,
    devShowIds:       false,
    /* v7.x redesign — side panel state. Persisted like every other
       preference in this app (settings.json via IPC), not localStorage
       — this app has zero prior localStorage usage, and keeping one
       consistent persistence path means "Reset Kanvaz" (which clears
       known settings/cache files) actually resets this too instead of
       leaving stray state behind. */
    sidePanelOpen:    false,
    sidePanelSection: 'boards',
    /* 9.2.0 — Low/Medium/High preview quality for 3D cards (renderer pixel
       ratio), PDF cards (canvas DPI) and Adobe file previews (decoded image
       size). Default Low, deliberately: unlike everything else in this
       list, this one trades visual sharpness for real GPU/CPU cost on a
       board with several heavy cards, so it opts up rather than down. See
       preview-quality.js for the actual numbers and a card's own
       Properties → "Preview quality" for the per-card override. */
    previewQuality:   'low',
    /* "Don't ask me again" from the external-link confirmation dialog
       (confirmExternalLink below) — off by default so the warning is
       shown at least once. */
    skipExternalLinkWarning: false
  };

  /* ── Settings migrations ──
     Each entry: { from: N, to: N+1, migrate: function(s) { ... return s; } }
     Runs in order when loaded _version < SETTINGS_VERSION.
     To add a new migration: bump SETTINGS_VERSION, add an entry here. */
  var SETTINGS_MIGRATIONS = [
    { from: 1, to: 2, migrate: function(s) {
      /* v1→v2: no transform needed, just establishes the versioning system.
         Future migrations go here, e.g.:
         if (s.oldKey !== undefined) { s.newKey = s.oldKey; delete s.oldKey; } */
      return s;
    }},
    { from: 2, to: 3, migrate: function(s) {
      /* v2→v3 (6.3.0): Top Mode is removed — topModeAutoOnTop no longer
         means anything, drop it rather than leave a dead key sitting in
         everyone's settings.json forever. Always-on-top becomes the
         default experience this version (see SETTINGS_DEFAULTS above) —
         deliberately overriding a prior explicit "off" here too, not
         just filling in the gap for people who never touched it, since
         this is a genuine, disclosed behavior change for this version
         (see CHANGELOG's 6.3.0 entry), not silent. Still one click/
         Command-Palette-entry away from turning back off. */
      delete s.topModeAutoOnTop;
      s.alwaysOnTop = true;
      return s;
    }},
    { from: 3, to: 4, migrate: function(s) {
      /* v3→v4: Reference Mode (click-through + window opacity) removed
         entirely — same "drop the dead key, don't leave it sitting in
         settings.json forever" reasoning as topModeAutoOnTop above. */
      delete s.windowOpacity;
      return s;
    }},
    { from: 4, to: 5, migrate: function(s) {
      /* v4→v5 (9.9.0): corner shape arrived with Soft as the default
         for new installs. Anyone who already has settings.json keeps the
         Round corners their boards show today, and an image border that
         was never a setting starts at the hairline every image card
         already has. Neither changes a pixel on their board. */
      s.cardCorners = 'round';
      if (s.imageBorder === undefined) s.imageBorder = 'hairline';
      return s;
    }}
  ];

  function migrateSettings(loaded) {
    var v = loaded._version || 1;
    if (v >= SETTINGS_VERSION) return loaded;
    for (var i = 0; i < SETTINGS_MIGRATIONS.length; i++) {
      var m = SETTINGS_MIGRATIONS[i];
      if (v === m.from) {
        loaded = m.migrate(loaded);
        v = m.to;
        loaded._version = v;
      }
    }
    return loaded;
  }

  var settings = {};

  /* The saved settings arrive over IPC after init. Anything that decides
     something at launch (the Home Screen, for one) has to wait for them, or
     it reads the defaults and ignores what the user saved. whenSettingsLoaded()
     resolves when the file has been read and applied, or after 4 seconds if
     it never arrives, so a broken settings file can never block startup. */
  var settingsLoaded = false;
  var settingsWaiters = [];
  function markSettingsLoaded() {
    settingsLoaded = true;
    applySettings();   /* a fresh install has no file, so nothing else applies the defaults once loading is done */
    var waiting = settingsWaiters;
    settingsWaiters = [];
    for (var wi = 0; wi < waiting.length; wi++) waiting[wi]();
  }
  function whenSettingsLoaded() {
    return new Promise(function(resolve) {
      if (settingsLoaded) { resolve(); return; }
      settingsWaiters.push(resolve);
      setTimeout(resolve, 4000);
    });
  }

  function loadSettings() {
    settings = JSON.parse(JSON.stringify(SETTINGS_DEFAULTS));
    applySettings();
    /* Load from userData via IPC */
    KanvazBridge.readSettings().then(function(result) {
      if (result && result.ok && result.data) {
        try {
          var loaded = JSON.parse(result.data);
          /* Decide this BEFORE migrating: migrateSettings() stamps the new
             _version onto the object, so asking afterwards always said "no
             migration happened" and a migration was never saved to disk. */
          var migrated = (loaded._version || 1) < SETTINGS_VERSION;
          loaded = migrateSettings(loaded);
          for (var k in loaded) {
            if (SETTINGS_DEFAULTS.hasOwnProperty(k)) settings[k] = loaded[k];
          }
          settings._version = SETTINGS_VERSION;
          applySettings();
          /* Persist migrated settings so migration only runs once */
          if (migrated) {
            KanvazBridge.writeSettings(JSON.stringify(settings)).catch(function() {});
          }
        } catch (e) {
          console.warn('[Kanvaz] Failed to parse settings, using defaults:', e.message);
        }
      }
      markSettingsLoaded();
    }).catch(function(e) {
      console.warn('[Kanvaz] settings IPC failed:', e);
      markSettingsLoaded();
    });
  }


  /* ── Remove the title bar (issue 44) ──
     The buttons are moved, not copied, so every click handler keeps working. They go to the foot of the side rail
     in a column. A 6 px strip along the top keeps the window draggable. Not offered on macOS, where the native
     window buttons live in that bar. */
  var titleBarHomes = null;
  function applyTitleBarRemoved(on) {
    if (document.documentElement.classList.contains('platform-mac')) on = false;
    var rail = document.getElementById('side-panel-rail');
    if (!rail) return;
    var isOn = document.body.classList.contains('titlebar-removed');
    if (on === isOn) return;
    var ids = ['btn-undo', 'btn-redo', 'btn-new', 'btn-open', 'btn-import', 'btn-save', 'btn-help', 'btn-account', 'account-menu', 'btn-moodlock', 'btn-minimize', 'btn-maximize', 'btn-close'];
    var i, el, tools = document.getElementById('rail-tools'), strip = document.getElementById('drag-strip');
    if (on) {
      if (!tools) { tools = document.createElement('div'); tools.id = 'rail-tools'; rail.appendChild(tools); }
      if (!strip) { strip = document.createElement('div'); strip.id = 'drag-strip'; document.body.appendChild(strip); }
      titleBarHomes = [];
      for (i = 0; i < ids.length; i++) {
        el = document.getElementById(ids[i]);
        if (!el) continue;
        titleBarHomes.push({ el: el, parent: el.parentNode, next: el.nextSibling });
        tools.appendChild(el);
      }
      document.body.classList.add('titlebar-removed');
    } else {
      if (titleBarHomes) {
        for (i = titleBarHomes.length - 1; i >= 0; i--) {
          var h = titleBarHomes[i];
          if (h.next && h.next.parentNode === h.parent) h.parent.insertBefore(h.el, h.next); else h.parent.appendChild(h.el);
        }
        titleBarHomes = null;
      }
      if (tools) tools.parentNode.removeChild(tools);
      if (strip) strip.parentNode.removeChild(strip);
      document.body.classList.remove('titlebar-removed');
    }
    if (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.drawGrid) setTimeout(KanvazCanvas.drawGrid, 50);
  }

  function saveSettings() {
    KanvazBridge.writeSettings(JSON.stringify(settings)).then(function() {}).catch(function(e) { console.warn('[Kanvaz] writeSettings IPC failed:', e); });
    applySettings();
  }

  /* Performance fix: "a lil lag in side panel open/close" — every
     open/close went through saveSettings() above, which does a full
     settings.json disk write over IPC AND re-runs applySettings()'s
     entire sweep (minimap, grid style, plugin theme, side panel
     re-sync, ...) synchronously in the same click handler, even though
     opening/closing the panel only changes two fields (sidePanelOpen/
     sidePanelSection) that nothing in applySettings() actually reacts
     to. Debounced, apply-free persistence for exactly this kind of
     high-frequency, low-stakes preference — the write still lands
     shortly after the last change, it just no longer blocks the toggle
     itself on a disk round trip + a full re-apply pass. */
  var persistDebounceTimer = null;
  function schedulePersist() {
    if (persistDebounceTimer) clearTimeout(persistDebounceTimer);
    persistDebounceTimer = setTimeout(function() {
      persistDebounceTimer = null;
      KanvazBridge.writeSettings(JSON.stringify(settings)).catch(function(e) { console.warn('[Kanvaz] writeSettings IPC failed:', e); });
    }, 400);
  }

  function applySettings() {
    /* v7.x redesign — the side panel's open/section state is read once
       at KanvazSidePanel.init() time, which runs synchronously right
       after loadSettings() kicks off its OWN async IPC read — meaning
       that first read sees only the in-memory defaults, not whatever
       was actually persisted from last session. applySettings() runs a
       second time once the real settings.json contents land (see
       loadSettings() below), so re-syncing here catches up to the real
       persisted state shortly after boot instead of silently ignoring
       it every single launch. */
    if (typeof KanvazSidePanel !== 'undefined' && KanvazSidePanel.refreshPersistedState) {
      KanvazSidePanel.refreshPersistedState();
    }

    /* Minimap */
    var mw = document.getElementById('minimap-wrap');
    if (mw) mw.style.display = settings.showMinimap ? '' : 'none';
    if (typeof KanvazMapView !== 'undefined' && KanvazMapView.setMinimapVisible) {
      KanvazMapView.setMinimapVisible(!!settings.showMinimap);
    }

    /* Grid */
    var grid = document.getElementById('canvas-grid');
    if (grid) grid.style.display = settings.dotGridVisible ? '' : 'none';
    var bgBoard = document.getElementById('canvas-container');
    if (bgBoard) bgBoard.style.backgroundColor = (typeof settings.canvasBgColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(settings.canvasBgColor)) ? settings.canvasBgColor : '';
    if (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.drawGrid) KanvazCanvas.drawGrid();
    if (typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.redraw) KanvazScratchBoard.redraw();

    /* Card shadows */
    var styleId = 'kanvaz-settings-style';
    var existing = document.getElementById(styleId);
    if (existing) existing.parentNode.removeChild(existing);

    var style = document.createElement('style');
    style.id = styleId;
    var css = '';

    if (!settings.cardShadows) {
      css += '.card { box-shadow: none !important; }\n';
    }

    /* 9.9.0 — corner shape is one custom property on the document root
       (the only thing that ever read --radius-card was the card frame and
       its own 3D children, which derive from it with calc()), so changing
       it never rebuilds a card and never moves a board. An image border is
       painted as a border, never an outline, so that never moves one
       either; the hideImageChrome block below intentionally comes after
       this so hiding the chrome wins over the accent choice. */
    var cornerRadius = settings.cardCorners === 'square' ? '0px'
                     : settings.cardCorners === 'soft'   ? '6px'
                     : '14px';
    if (settingsLoaded) document.documentElement.style.setProperty('--radius-card', cornerRadius);   /* before the file is read, keep the stylesheet's value so an existing install never flashes a different shape */

    if (settings.imageBorder === 'none') {
      css += '.card-image, .card-gif { border-color: transparent !important; }\n';
    } else if (settings.imageBorder === 'accent') {
      css += '.card-image, .card-gif { border-color: var(--color-accent) !important; }\n';
    }

    /* Issue 24 — image and GIF cards only. A transparent border rather
       than border:none keeps the card's box the exact same size, so
       flipping the toggle never shifts a single card by a pixel; the bar
       is absolutely positioned at the bottom of the card, so removing it
       leaves the picture filling the whole card with no gap. */
    if (settings.hideImageChrome) {
      css += '.card-image, .card-gif { border-color: transparent !important; }\n';
      css += '.card-image > .card-bar, .card-gif > .card-bar { display: none !important; }\n';
      /* A GIF's picture is drawn at calc(100% - 24px) to leave room for
         that strip, so once the strip is gone the picture has to take the
         space back or the card ends in a 24px empty band. */
      css += '.card-gif > img { height: 100% !important; }\n';
    }

    if (!settings.animationsOn) {
      css += '* { transition: none !important; animation: none !important; }\n';
    }

    style.textContent = css;
    document.head.appendChild(style);

    /* Empty-state hint text reflects double-click setting */
    var hint = document.getElementById('empty-sub-hint');
    if (hint) {
      hint.innerHTML = settings.doubleClickCreatesNote
        ? 'Double-click to add a note · Ctrl+V to paste an image'
        : 'Right-click for options · Ctrl+V to paste an image';
    }

    /* Preview quality (9.2.0) — re-apply to every already-open 3D/PDF card
       immediately, so changing this in Settings doesn't need a reload to
       take effect. Adobe file previews pick it up next time they render
       (see KanvazCards.applyPreviewQuality's own comment). */
    if (typeof KanvazCards !== 'undefined' && KanvazCards.applyPreviewQuality) {
      KanvazCards.applyPreviewQuality();
    }

    /* Always on top — apply persisted value. Goes through KanvazApp's
       own syncAlwaysOnTop() (v6.3.0), not a direct KanvazBridge call —
       app.js's toggleAlwaysOnTop()/Command Palette entry keeps its own
       in-memory copy of this flag, and without this sync call it would
       drift out of step with the real window state on the very first
       Settings-panel or startup application of this value, flipping
       the wrong direction the next time it's toggled. */
    /* Self-audit catch (v8.7.0 Top Mode review): applySettings() runs on
       EVERY Settings-panel change, not just this checkbox — so without
       this guard, flipping any unrelated toggle (theme, Smart Search,
       whatever) while Top Mode has forced always-on-top ON would
       silently re-apply the plain persisted value here and drop the
       window out of always-on-top, even though the Top Mode badge and
       accent border stay on screen claiming it's still active. Skip the
       live re-apply while Top Mode owns this control — instead call
       KanvazApp.noteSettingChangedDuringTopMode so it refreshes what
       gets restored on exit, so the user's real new preference isn't
       silently discarded when they eventually press Ctrl+Shift+T again. */
    if (typeof KanvazApp !== 'undefined' && ((KanvazApp.isTopModeActive && KanvazApp.isTopModeActive()) || (KanvazApp.isMoodLockActive && KanvazApp.isMoodLockActive()))) {
      if (KanvazApp.noteSettingChangedDuringTopMode) KanvazApp.noteSettingChangedDuringTopMode('alwaysOnTop', !!settings.alwaysOnTop);
    } else if (typeof KanvazApp !== 'undefined' && KanvazApp.syncAlwaysOnTop) {
      KanvazApp.syncAlwaysOnTop(!!settings.alwaysOnTop);
    } else if (typeof KanvazBridge !== 'undefined' && KanvazBridge.setAlwaysOnTop) {
      KanvazBridge.setAlwaysOnTop(!!settings.alwaysOnTop);
    }

    /* Smart Search (v6.3.0) - spawns/kills the actual worker process in
       main.js to match the setting; this is the real off switch, not
       just a UI state. Safe to call every time applySettings() runs
       (startup, and every Settings-panel change) - main.js's handler is
       already idempotent (no-ops if the worker's already in the state
       being requested). */
    if (typeof KanvazBridge !== 'undefined' && KanvazBridge.setSmartSearchEnabled) {
      KanvazBridge.setSmartSearchEnabled(!!settings.smartSearchEnabled);
    }

    /* Auto-hide toolbar — a persistent setting, independent of anything
       else, that hides toolbar/titlebar chrome until you hover the top
       edge. */
    /* Same Top-Mode guard as always-on-top above, for the same reason. */
    if (typeof KanvazApp !== 'undefined' && KanvazApp.isTopModeActive && KanvazApp.isTopModeActive()) {
      if (KanvazApp.noteSettingChangedDuringTopMode) KanvazApp.noteSettingChangedDuringTopMode('autoHideChrome', !!settings.autoHideChrome);
    } else if (typeof KanvazUI !== 'undefined' && KanvazUI.setChromeAutoHide) {
      KanvazUI.setChromeAutoHide(!!settings.autoHideChrome);
    }

    applyTitleBarRemoved(!!settings.titleBarRemoved);
    if (typeof KanvazIsland !== 'undefined' && KanvazIsland.applyPosition) KanvazIsland.applyPosition(settings);
    if (typeof KanvazTaskTracker !== 'undefined' && KanvazTaskTracker.refreshWidget) KanvazTaskTracker.refreshWidget();
    if (typeof KanvazAppearance !== 'undefined') KanvazAppearance.apply(settings);

    /* Dev Mode: FPS / render-time overlay */
    syncFpsOverlay(!!settings.devShowFPS);

    /* Dev Mode: show card/connection IDs — pure CSS attr() overlay for
       cards (DOM id) and Map View nodes (data-ref-id); connection IDs
       are handled in map-view.js's renderLines() since SVG text needs
       an actual element, not a CSS pseudo-element. */
    var idStyleId = 'kanvaz-dev-ids-style';
    var existingIdStyle = document.getElementById(idStyleId);
    if (existingIdStyle) existingIdStyle.parentNode.removeChild(existingIdStyle);
    if (settings.devShowIds) {
      var idStyle = document.createElement('style');
      idStyle.id = idStyleId;
      idStyle.textContent =
        '.card::after { content: attr(id); position:absolute; top:2px; left:4px; font-size:9px; font-family:var(--font-mono); color:var(--color-accent); background:rgba(0,0,0,0.7); padding:1px 4px; border-radius:3px; pointer-events:none; z-index:100; }\n' +
        '.map-node::after { content: attr(data-ref-id); position:absolute; bottom:-16px; left:0; font-size:9px; font-family:var(--font-mono); color:var(--color-accent); background:rgba(0,0,0,0.7); padding:1px 4px; border-radius:3px; pointer-events:none; z-index:50; white-space:nowrap; }';
      document.head.appendChild(idStyle);
    }

    /* Theme — apply to root element */
    var theme = settings.theme || 'dark';
    if (typeof KanvazPluginAPI !== 'undefined' && KanvazPluginAPI._applyTheme) {
      KanvazPluginAPI._applyTheme(theme);
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }

    /* Restart autosave timer with current interval setting */
    if (typeof KanvazBoards !== 'undefined' && KanvazBoards.startAutosave) {
      KanvazBoards.startAutosave();
    }
  }

  /* ── Dev Mode: FPS / render-time overlay ── */
  var fpsRafId = null;
  var fpsFrameCount = 0;
  var fpsLastTime = 0;
  var fpsLastFrameStart = 0;

  function syncFpsOverlay(enabled) {
    var el = document.getElementById('dev-fps-overlay');
    if (enabled && !el) {
      el = document.createElement('div');
      el.id = 'dev-fps-overlay';
      /* Direct feedback: this sat at top:8/left:8, directly on top of
         the Kanvaz logo (board titlebar's own logo, and the Home
         Screen's wordmark+icon both live in that exact corner) —
         confirmed via screenshot, the FPS text and "Kanvaz" wordmark
         were literally overlapping. Bottom-left instead, above both
         the status bar's Cards/Zoom/Pos row and the Top Mode badge
         (bottom:36px) — this is genuinely empty space on every screen
         this dev overlay can appear on. */
      el.style.cssText = [
        'position:fixed', 'bottom:70px', 'left:8px', 'z-index:99999',
        'background:rgba(0,0,0,0.7)', 'color:#4CAF82',
        'font-family:var(--font-mono)', 'font-size:11px',
        'padding:4px 8px', 'border-radius:4px', 'pointer-events:none',
        'white-space:pre'
      ].join(';');
      document.body.appendChild(el);
      fpsFrameCount = 0;
      fpsLastTime = performance.now();
      fpsLoop();
    } else if (!enabled && el) {
      el.remove();
      if (fpsRafId) { cancelAnimationFrame(fpsRafId); fpsRafId = null; }
    }
  }

  function fpsLoop() {
    var now = performance.now();
    var frameTime = fpsLastFrameStart ? (now - fpsLastFrameStart) : 0;
    fpsLastFrameStart = now;
    fpsFrameCount++;

    if (now - fpsLastTime >= 500) {
      var fps = Math.round((fpsFrameCount * 1000) / (now - fpsLastTime));
      var el = document.getElementById('dev-fps-overlay');
      if (el) el.textContent = 'FPS: ' + fps + '\nframe: ' + frameTime.toFixed(1) + 'ms';
      fpsFrameCount = 0;
      fpsLastTime = now;
    }
    fpsRafId = requestAnimationFrame(fpsLoop);
  }

  /* ── Dev Mode: export debug info for bug reports ── */
  function exportDebugInfo() {
    var cards = (typeof KanvazCards !== 'undefined') ? KanvazCards.getAll() : {};
    var cardCount = Object.keys(cards).length;
    var connCount = 0;
    if (typeof KanvazConnections !== 'undefined' && KanvazConnections.serialise) {
      connCount = KanvazConnections.serialise().length;
    }
    var infoLines = [
      'Kanvaz Debug Info',
      '==================',
      'Version: ' + (typeof KanvazBoards !== 'undefined' && KanvazBoards.getVersion ? KanvazBoards.getVersion() : 'unknown'),
      'Platform: ' + navigator.platform,
      'User agent: ' + navigator.userAgent,
      'Theme: ' + (settings.theme || 'dark'),
      'Cards on current board: ' + cardCount,
      'Connections (file-level): ' + connCount,
      'Window size: ' + window.innerWidth + 'x' + window.innerHeight,
      'Settings: ' + JSON.stringify(settings, null, 2)
    ];

    /* Exceptional-level debugging: recent errors from THIS session
       (KanvazErrors.getRecentErrors(), capped at 25), whether or not
       the user actually caught the toast before it dismissed — a bug
       report copied via this button now carries the real error
       history instead of relying on that timing. */
    if (typeof KanvazErrors !== 'undefined' && KanvazErrors.getRecentErrors) {
      var errLog = KanvazErrors.getRecentErrors();
      infoLines.push('');
      infoLines.push('Recent errors this session (' + errLog.length + '):');
      if (!errLog.length) {
        infoLines.push('  (none)');
      } else {
        for (var ei = 0; ei < errLog.length; ei++) {
          var e = errLog[ei];
          infoLines.push('  [' + e.time + '] ' + e.code + ': ' + e.message + (e.detail ? ': ' + e.detail : ''));
        }
      }
    }

    var info = infoLines.join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(info).then(function() {
        KanvazUI.toast('Debug info copied to clipboard');
      }, function() {
        KanvazUI.toast('Could not copy — clipboard access denied', 'error');
      });
    } else {
      KanvazUI.toast('Clipboard unavailable', 'error');
    }
  }

  /* ── Reset Kanvaz (settings & cache only) ──
     Explicitly, prominently states what this does and doesn't touch —
     this is a destructive-feeling action even though it can never
     reach a saved board file by construction (main.js's handler only
     ever touches paths under userData, and boards live wherever the
     user saved them, entirely outside that). */
  function confirmResetAppData() {
    KanvazUI.showDialog(
      'Reset Kanvaz?',
      'This clears settings, the recent-files list, and the autosave/recovery cache, then restarts Kanvaz with defaults. Your saved .kanvaz board files are never touched — this only ever affects app-internal preferences and cache. Any unsaved changes in the board you currently have open will be lost, the same as closing without saving. "Reset & Clear Caches" also wipes Electron’s own HTTP/GPU/local-storage caches — slower to rebuild on next launch, but the move if something looks visually broken and a normal reset didn’t fix it.',
      [
        { label: 'Reset', cls: 'danger', action: function() { doResetAppData(false); } },
        { label: 'Reset & Clear Caches', cls: 'danger', action: function() { doResetAppData(true); } },
        { label: 'Cancel', cls: 'primary', action: function() {} }
      ]
    );
  }

  function doResetAppData(clearCaches) {
    KanvazBridge.resetAppData(clearCaches).then(function(result) {
      if (result && result.ok) {
        KanvazUI.toast('Reset complete — restarting…');
        setTimeout(function() { KanvazBridge.relaunchApp(); }, 800);
      } else {
        KanvazUI.toast('Reset failed: ' + ((result && result.error) || 'unknown error'), 'error');
      }
    }, function() {
      KanvazUI.toast('Reset failed — could not reach the app process', 'error');
    });
  }

  /* Bug-bounty fix: "search settings, tools and about... all stuff in
     app can be searched" + direct repro "search grid, no results" —
     the search bar's command dropdown (app.js's updateCommandResults)
     only ever matched KanvazCommands' registry, and no individual
     Settings row (e.g. "Grid style") was ever registered there — only
     the generic "Settings" command was. Typing "grid" had nothing to
     fuzzy-match against. This static label list mirrors every real row
     below (kept as plain strings, not the live row objects, since the
     row objects are only built inside renderSettingsInto() and some —
     Theme's plugin-added options — are dynamic at render time; a
     command doesn't need the row's live value, only enough to find and
     jump to it) and is turned into one real, searchable command per
     row by registerSettingsSearchCommands() below. `advanced:true`
     entries live inside the collapsed Advanced section and need it
     auto-expanded on jump — see jumpToSettingRow(). */
  var SETTINGS_SEARCH_INDEX = [
    'Theme', 'Show minimap', 'Grid lines', 'Grid style', 'Card shadows', 'Animations',
    'Corner shape', 'Image card border', 'Keyboard shortcuts', 'Rebind keys', 'Scroll gesture', 'Drag-zoom speed (Ctrl+middle-drag)', 'Ctrl+scroll zoom speed', 'When you crop a picture', 'Island tools', 'Grid colour', 'Background colour',
    'Kanvaz Doctor (check this install)', 'Hide title & border on image cards', 'Default preview quality (3D, PDF, Adobe files)', 'Ctrl+left-drag zooms (tablets without a wheel)',
    'Show Home Screen on startup', 'Confirm before delete',
    'Left-drag empty canvas to pan', 'Auto-hide toolbar (hover top edge to reveal)',
    'Double-click canvas creates note', 'Snap to grid (move & resize)', 'Snap increment',
    'Always on top (default: on)', 'Autosave (seconds)', 'Default card width (px)',
    'Smart Search (on-device NLP, off by default)'
  ];
  var SETTINGS_SEARCH_INDEX_ADVANCED = [
    'FPS / render-time overlay', 'Show card/connection IDs', 'Run diagnostics now',
    'Generate 50 test cards', 'Export debug info', 'Load unpacked plugin…',
    'Reset Kanvaz (settings & cache only)'
  ];

  function slugifyLabel(label) {
    return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }

  /* Opens Settings (if not already showing) then scrolls the matching
     row into view and flashes it — same "find it, don't just open the
     section and make me hunt" bar the persistent Smart Folders list
     and the search-bar command results already set. Retries briefly
     since the row may not exist in the DOM yet (Settings section still
     switching in / renderSettingsInto() still running). */
  function jumpToSettingRow(label, isAdvanced) {
    /* 9.9.2: Settings is a window now. Open it with the name already in the search box. */
    if (typeof KanvazSettingsWindow !== 'undefined' && KanvazSettingsWindow.openSearch) { KanvazSettingsWindow.openSearch(label); return; }
    var id = 'setting-row-' + slugifyLabel(label);

    function attempt(triesLeft) {
      var el = document.getElementById(id);
      if (!el) {
        if (triesLeft > 0) setTimeout(function() { attempt(triesLeft - 1); }, 60);
        return;
      }
      if (isAdvanced && el.parentNode && el.parentNode.style.display === 'none') {
        var toggle = el.parentNode.previousElementSibling;
        if (toggle) toggle.click();
      }
      setTimeout(function() {
        el.scrollIntoView({ block: 'center', behavior: (typeof KanvazAppearance !== 'undefined' && KanvazAppearance.scrollBehavior) ? KanvazAppearance.scrollBehavior() : 'smooth' });
        var prevBg = el.style.background;
        var prevTransition = el.style.transition;
        el.style.transition = 'background 0.25s';
        el.style.background = 'var(--color-accent-bg)';
        setTimeout(function() {
          el.style.background = prevBg;
          el.style.transition = prevTransition;
        }, 1100);
      }, isAdvanced ? 120 : 20);
    }
    attempt(10);
  }

  function registerSettingsSearchCommands() {
    if (typeof KanvazCommands === 'undefined') return;

    function register(label, isAdvanced) {
      KanvazCommands.registerCommand('settings.' + slugifyLabel(label), {
        label: 'Settings: ' + label,
        showInPalette: true,
        run: function() {
          if (typeof KanvazSidePanel !== 'undefined' && KanvazSidePanel.showSection) {
            KanvazSidePanel.showSection('settings');
          }
          setTimeout(function() { jumpToSettingRow(label, isAdvanced); }, 80);
        }
      });
    }

    for (var i = 0; i < SETTINGS_SEARCH_INDEX.length; i++) register(SETTINGS_SEARCH_INDEX[i], false);
    for (var j = 0; j < SETTINGS_SEARCH_INDEX_ADVANCED.length; j++) register(SETTINGS_SEARCH_INDEX_ADVANCED[j], true);
  }

  /* v7.x redesign — renders directly into the side panel's content pane
     instead of building its own floating popover. Reorganized from 8
     flat section fragments (two of which were single-setting orphans:
     "Window" had only alwaysOnTop, "Smart Search" had only its enable
     toggle) into docs/SETTINGS_UX_PLAN.md's structure: Appearance /
     Appearance / Canvas & Input / Files and boards, plus Plugins (kept
     top-level — regular users install plugins, it's not a developer
     feature) and a collapsible Advanced section, closed by default so a
     casual user never sees FPS overlays and reset buttons ahead of
     anything they'd actually look for. Advanced itself is further split
     into Diagnostics / Plugin Dev / Reset sub-headers rather than one
     flat list — "Load unpacked plugin…" is a plugin-development
     workflow, unrelated to the FPS overlay or test-card generator next
     to it, and a flat dump of unrelated dev tools is exactly the "feels
     mixed up" feedback this whole reorganization exists to fix. */
  /* Settings, Keyboard shortcuts: every action in the keymap registry with its live binding.
     Click a key, press the new combination. Conflicts are refused with the action that owns the
     key. Esc cancels. Overrides are saved in settings.keybindings. */
  function buildKeyboardSection(panel) {
    if (typeof KanvazShortcuts === 'undefined' || typeof KanvazKeymap === 'undefined') return;
    var km = KanvazShortcuts.getKeymap();
    var pretty = KanvazShortcuts.prettyBinding;

    var hdr = document.createElement('div');
    hdr.id = 'setting-row-keyboard-shortcuts';
    hdr.style.cssText = 'font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--color-text-3);margin:22px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--color-border);';
    hdr.textContent = 'Keyboard shortcuts';
    panel.appendChild(hdr);

    var hint = document.createElement('div');
    hint.style.cssText = 'color:var(--color-text-3);font-size:12px;line-height:1.45;margin-bottom:8px;';
    hint.textContent = 'Click a key, then press the new combination. Esc cancels. Text editing keys (Ctrl+C, Ctrl+V and friends) and mouse gestures are fixed by the system.';
    panel.appendChild(hint);

    var capturing = null;   /* { stop: function } */
    var refreshers = [];
    function repaintAll() { for (var ri = 0; ri < refreshers.length; ri++) refreshers[ri](); }

    function persist() {
      settings.keybindings = km.overrides();
      saveSettings();
    }

    function keyButtonStyle(changed) {
      return 'font-family:var(--font-mono);font-size:11px;min-width:84px;text-align:center;background:var(--color-surface-2);border:1px solid ' +
        (changed ? 'var(--color-accent)' : 'var(--color-border-2)') +
        ';border-radius:4px;color:var(--color-text-2);padding:3px 8px;cursor:pointer;white-space:nowrap;';
    }

    function buildActionRow(a, target) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--color-border);';
      var name = document.createElement('span');
      name.style.cssText = 'color:var(--color-text-2);font-size:12px;flex:1;min-width:0;';
      name.textContent = a.label;
      var btn = document.createElement('button');
      var reset = document.createElement('button');
      reset.textContent = 'Reset';
      reset.title = 'Back to ' + pretty(a.def);
      reset.style.cssText = 'background:none;border:none;color:var(--color-text-3);font-size:11px;font-family:var(--font-ui);cursor:pointer;padding:2px 4px;';

      function paint() {
        btn.textContent = pretty(km.binding(a.id));
        var changed = !km.isDefault(a.id);
        btn.style.cssText = keyButtonStyle(changed);
        reset.style.visibility = changed ? 'visible' : 'hidden';
      }
      refreshers.push(paint);
      paint();

      reset.onclick = function() { km.reset(a.id); persist(); repaintAll(); };

      btn.onclick = function() {
        if (capturing) capturing.stop();
        btn.textContent = 'Press keys…';
        btn.style.cssText = keyButtonStyle(true);
        function onKey(ev) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          if (ev.key === 'Escape' && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.shiftKey) { stop(); return; }
          var b = KanvazKeymap.fromEvent(ev);
          if (!b) return;   /* a modifier on its own: keep waiting */
          var res = km.setBinding(a.id, b);
          if (!res.ok) {
            if (typeof KanvazUI !== 'undefined' && KanvazUI.toast) KanvazUI.toast(pretty(b) + ' ' + res.error, 'error');
            return;
          }
          persist();
          stop();
        }
        function stop() {
          window.removeEventListener('keydown', onKey, true);
          capturing = null;
          repaintAll();
        }
        window.addEventListener('keydown', onKey, true);
        capturing = { stop: stop };
      };

      row.appendChild(name);
      row.appendChild(btn);
      row.appendChild(reset);
      target.appendChild(row);
    }

    var actions = KanvazKeymap.actions();
    var order = [], byGroup = {};
    for (var i = 0; i < actions.length; i++) {
      var g = actions[i].group;
      if (!byGroup[g]) { byGroup[g] = []; order.push(g); }
      byGroup[g].push(actions[i]);
    }
    for (var gi = 0; gi < order.length; gi++) {
      var det = document.createElement('details');
      det.style.cssText = 'margin:2px 0;';
      var sum = document.createElement('summary');
      sum.style.cssText = 'cursor:pointer;color:var(--color-text);font-size:12px;padding:7px 0;';
      sum.textContent = order[gi];
      det.appendChild(sum);
      for (var ai = 0; ai < byGroup[order[gi]].length; ai++) buildActionRow(byGroup[order[gi]][ai], det);
      panel.appendChild(det);
    }

    var resetAll = document.createElement('button');
    resetAll.textContent = 'Reset all keys to defaults';
    resetAll.style.cssText = 'margin-top:10px;background:var(--color-accent-bg);border:1px solid var(--color-accent);border-radius:6px;color:var(--color-accent);padding:5px 12px;font-size:11px;font-family:var(--font-ui);cursor:pointer;';
    resetAll.onclick = function() { km.resetAll(); persist(); repaintAll(); };
    panel.appendChild(resetAll);
  }

  function renderSettingsInto(container, opts) {
    /* opts.only: 'keys', 'plugins' or 'advanced' renders just that block (used by the Settings window). */
    var only = opts && opts.only ? opts.only : '';
    var mark = { rows: 0, keys: 0, plugins: 0 };
    container.innerHTML = '';
    currentPluginsListEl = null;
    lastSettingsContainer = container;

    var panel = document.createElement('div');
    panel.style.cssText = 'padding:0 16px 16px;';

    var themeOptions = [['dark', 'Dark'], ['light', 'Light']];
    if (typeof KanvazPluginAPI !== 'undefined' && KanvazPluginAPI._getAllThemes) {
      var pluginThemeList = KanvazPluginAPI._getAllThemes();
      for (var ti = 0; ti < pluginThemeList.length; ti++) {
        themeOptions.push([pluginThemeList[ti].id, pluginThemeList[ti].name]);
      }
    }

    var rows = [
      { section: 'Appearance' },
      { key: 'theme',           label: 'Theme',                 type: 'select', options: themeOptions },
      { key: 'showMinimap',     label: 'Show minimap',          type: 'toggle' },
      { key: 'dotGridVisible',  label: 'Grid lines',            type: 'toggle' },
      { key: 'gridStyle',       label: 'Grid style',            type: 'select', options: [
        ['reference', 'Reference (default)'],
        ['3d',        '3D — origin axes'],
        ['gamedev',   'Game Dev: tile grid'],
        ['ruled',     'Ruled lines']
      ] },
      { key: 'gridColor',       label: 'Grid colour',           type: 'color' },
      { key: 'canvasBgColor',   label: 'Background colour',     type: 'color' },
      { key: 'cardShadows',     label: 'Card shadows',          type: 'toggle' },
      { key: 'hideImageChrome', label: 'Hide title & border on image cards', type: 'toggle' },
      { key: 'cardCorners',     label: 'Corner shape',          type: 'select', options: [
        ['soft',   'Soft'],
        ['round',  'Round'],
        ['square', 'Square']
      ] },
      { key: 'imageBorder',     label: 'Image card border',     type: 'select', options: [
        ['hairline', 'Hairline (default)'],
        ['none',     'None'],
        ['accent',   'Accent']
      ] },
      { key: 'animationsOn',    label: 'Animations',            type: 'toggle' },
      /* Preview Quality used to be a whole section with this one row in it —
         the last of the single-setting orphans this reorganisation set out
         to remove. It is a display preference, so it belongs in Appearance,
         next to shadows, image chrome and animations. */
      { key: 'previewQuality',  label: 'Default preview quality (3D, PDF, Adobe files)', type: 'select', options: [
        ['low',    'Low (default)'],
        ['medium', 'Medium'],
        ['high',   'High']
      ], onSelect: function(v) {
        if (v === 'high' && typeof KanvazUI !== 'undefined' && KanvazUI.toast) {
          KanvazUI.toast(KanvazPreviewQuality.HIGH_WARNING, 'warning');
        }
      } },
      { section: 'Canvas & Input' },
      { key: 'leftDragPan',     label: 'Left-drag empty canvas to pan', type: 'toggle' },
      { key: 'ctrlDragZoom',    label: 'Ctrl+left-drag zooms (tablets without a wheel)', type: 'toggle' },
      { key: 'autoHideChrome',  label: 'Auto-hide toolbar (hover top edge to reveal)', type: 'toggle' },
      { key: 'scrollGesture', label: 'Scroll gesture', type: 'select', options: [
        ['auto', 'Trackpad pans, wheel zooms'],
        ['zoom', 'Always zoom']
      ] },
      { key: 'dragZoomSpeed', label: 'Drag-zoom speed (Ctrl+middle-drag)', type: 'slider', min: 1, max: 8, step: 0.5 },
      { key: 'wheelZoomSpeed', label: 'Ctrl+scroll zoom speed', type: 'slider', min: 1, max: 8, step: 0.5 },
      { label: 'Island tools', type: 'button', buttonLabel: 'Edit', action: function() { if (typeof KanvazIsland !== 'undefined') KanvazIsland.openCustomise(); } },
      { key: 'cropMode', label: 'When you crop a picture', type: 'select', options: [['shrink', 'The card shrinks to the crop'], ['keep', 'The card keeps its size']] },
      { key: 'doubleClickCreatesNote', label: 'Double-click canvas creates note', type: 'toggle' },
      { key: 'gridSnapEnabled', label: 'Snap to grid (move & resize)', type: 'toggle' },
      { key: 'gridSnapIncrement', label: 'Snap increment', type: 'select', options: [['minor','Minor (24px)'],['major','Major (120px)']] },
      { key: 'alwaysOnTop',     label: 'Always on top (default: on)', type: 'toggle' },
      { section: 'Files and boards' },
      { key: 'openOnStartup',   label: 'Show Home Screen on startup', type: 'toggle' },
      { key: 'confirmDelete',   label: 'Confirm before delete', type: 'toggle' },
      { key: 'autosaveInterval',label: 'Autosave (seconds)',    type: 'number', min: 10, max: 300 },
      { key: 'defaultCardW',    label: 'Default card width (px)',type: 'number', min: 80, max: 1200 },
      { key: 'smartSearchEnabled', label: 'Smart Search (on-device NLP, off by default)', type: 'toggle' }
    ];

    /* Split into sub-groups (Diagnostics / Plugin Dev / Reset) rather
       than one flat list — "Load unpacked plugin…" is a plugin-
       development workflow, unrelated to the FPS overlay/test-card/
       reset tools next to it, and lumping them together is exactly the
       "mixed up, not categorized" feedback this whole Settings
       reorganization exists to fix (docs/SETTINGS_UX_PLAN.md). buildRow()
       already renders `{ section: ... }` as a sub-header wherever it
       appears, so this needs no new rendering logic. */
    var advancedRows = [
      { section: 'Diagnostics' },
      { key: 'devShowFPS',      label: 'FPS / render-time overlay', type: 'toggle' },
      { key: 'devShowIds',      label: 'Show card/connection IDs',  type: 'toggle' },
      { label: 'Run diagnostics now', type: 'button', buttonLabel: 'Run',
        action: function() {
          if (typeof KanvazMapView !== 'undefined' && KanvazMapView.diagnose) {
            KanvazMapView.diagnose();
            KanvazUI.toast('Diagnostics run — see console (F12 / Ctrl+Shift+I)');
          } else {
            KanvazUI.toast('Diagnostics only available in Map View', 'error');
          }
        } },
      { label: 'Generate 50 test cards', type: 'button', buttonLabel: 'Generate',
        action: function() {
          if (typeof KanvazCards !== 'undefined' && KanvazCards.generateTestCards) {
            var vp = (typeof KanvazCanvas !== 'undefined') ? KanvazCanvas.getViewport() : null;
            var bx = vp ? (-vp.tx / vp.scale) + 60 : 60;
            var by = vp ? (-vp.ty / vp.scale) + 60 : 60;
            KanvazCards.generateTestCards(50, bx, by);
            KanvazUI.toast('Generated 50 test cards');
          }
        } },
      { label: 'Export debug info', type: 'button', buttonLabel: 'Copy',
        action: function() { exportDebugInfo(); } },
      { section: 'Plugin Dev' },
      { label: 'Load unpacked plugin…', type: 'button', buttonLabel: 'Load',
        action: function() {
          if (typeof KanvazPluginLoader === 'undefined' || !KanvazPluginLoader.loadUnpacked) {
            KanvazUI.toast('Not available in this build', 'error');
            return;
          }
          KanvazPluginLoader.loadUnpacked().then(function(result) {
            if (!result || result.cancelled) return;
            if (result.ok) {
              KanvazUI.toast('Loaded "' + result.manifest.name + '" (dev mode — click Load again to reload after edits)');
              if (currentPluginsListEl) refreshPluginsList(currentPluginsListEl);
            } else {
              KanvazUI.toast(result.error || 'Could not load that folder', 'error');
            }
          });
        } },
      { section: 'Support' },
      { label: 'Kanvaz Doctor (check this install)', type: 'button', buttonLabel: 'Open',
        action: function() { if (typeof KanvazDoctor !== 'undefined') KanvazDoctor.open(); } },
      { section: 'Reset' },
      { label: 'Reset Kanvaz (settings & cache only)', type: 'button', buttonLabel: 'Reset',
        action: function() { confirmResetAppData(); } }
    ];

    function buildRow(row, target) {
        target = target || panel;
        /* Section header */
        if (row.section) {
          var hdr = document.createElement('div');
          hdr.style.cssText = 'font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--color-text-3);margin:22px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--color-border);';
          hdr.textContent = row.section;
          target.appendChild(hdr);
          return;
        }
        var el = document.createElement('div');
        el.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid var(--color-border);';
        /* Jump target for registerSettingsSearchCommands() above — same
           slug the command's jumpToSettingRow() call looks up. */
        el.id = 'setting-row-' + slugifyLabel(row.label);

        var lbl = document.createElement('span');
        lbl.style.cssText = 'color:var(--color-text-2);font-size:13px;line-height:1.35;';
        lbl.textContent = row.label;
        el.appendChild(lbl);

        if (row.type === 'toggle') {
          var track = document.createElement('div');
          track.style.cssText = 'position:relative;width:34px;height:18px;border-radius:9px;cursor:pointer;transition:background 0.2s;background:' + (settings[row.key] ? 'var(--color-accent)' : 'var(--color-border-2)') + ';flex-shrink:0;';

          var thumb = document.createElement('div');
          thumb.style.cssText = 'position:absolute;top:2px;left:' + (settings[row.key] ? '16px' : '2px') + ';width:14px;height:14px;border-radius:50%;background:#fff;transition:left 0.2s;';
          track.appendChild(thumb);

          track.onclick = function() {
            settings[row.key] = !settings[row.key];
            track.style.background = settings[row.key] ? 'var(--color-accent)' : 'var(--color-border-2)';
            thumb.style.left = settings[row.key] ? '16px' : '2px';
            saveSettings();
          };

          el.appendChild(track);

        } else if (row.type === 'number') {
          var inp = document.createElement('input');
          inp.type = 'number';
          inp.min  = row.min;
          inp.max  = row.max;
          inp.value = settings[row.key];
          inp.style.cssText = 'width:72px;background:var(--color-surface-2);border:1px solid var(--color-border);border-radius:6px;color:var(--color-text);padding:4px 8px;font-size:12px;font-family:var(--font-mono);text-align:right;outline:none;';
          var applyNumber = function(clampBox) {
            var v = parseInt(inp.value);
            if (!isNaN(v)) {
              settings[row.key] = Math.max(row.min, Math.min(row.max, v));
              if (clampBox) inp.value = settings[row.key];
              saveSettings();
            }
          };
          inp.oninput = function() { applyNumber(false); };   /* live while typing or dragging */
          inp.onchange = function() { applyNumber(true); };
          el.appendChild(inp);

        } else if (row.type === 'color') {
          var cw = document.createElement('div');
          cw.style.cssText = 'display:flex;align-items:center;gap:8px;flex-shrink:0;';
          var ci = document.createElement('input');
          ci.type = 'color';
          ci.style.cssText = 'width:34px;height:24px;';
          var isHex = typeof settings[row.key] === 'string' && /^#[0-9a-fA-F]{6}$/.test(settings[row.key]);
          ci.value = isHex ? settings[row.key] : '#7c7c90';
          ci.addEventListener('change', function() { settings[row.key] = ci.value; saveSettings(); rb.style.visibility = 'visible'; });
          var rb = document.createElement('button');
          rb.type = 'button'; rb.textContent = 'Auto';
          rb.style.cssText = 'background:none;border:1px solid var(--color-border-2);border-radius:6px;color:var(--color-text-2);font-size:11px;padding:3px 8px;cursor:pointer;visibility:' + (isHex ? 'visible' : 'hidden') + ';';
          rb.addEventListener('click', function() { settings[row.key] = ''; saveSettings(); rb.style.visibility = 'hidden'; });
          cw.appendChild(ci); cw.appendChild(rb);
          el.appendChild(cw);

        } else if (row.type === 'slider') {
          var sw = document.createElement('div');
          sw.style.cssText = 'display:flex;align-items:center;gap:8px;flex-shrink:0;';
          var rng = document.createElement('input');
          rng.type = 'range'; rng.min = row.min; rng.max = row.max; rng.step = row.step || 1;
          rng.style.width = '110px';
          rng.value = Number(settings[row.key]) || row.min;
          var ro = document.createElement('span');
          ro.style.cssText = 'width:28px;text-align:right;font:12px var(--font-mono);color:var(--color-text-2);';
          ro.textContent = rng.value;
          rng.oninput = function() { settings[row.key] = Number(rng.value); ro.textContent = rng.value; saveSettings(); };
          rng.onchange = function() { settings[row.key] = Number(rng.value); saveSettings(); };
          sw.appendChild(rng); sw.appendChild(ro);
          el.appendChild(sw);

        } else if (row.type === 'select') {
          var sel = document.createElement('select');
          sel.style.cssText = 'width:112px;background:var(--color-surface-2);border:1px solid var(--color-border);border-radius:6px;color:var(--color-text);padding:4px 8px;font-size:12px;font-family:var(--font-ui);outline:none;flex-shrink:0;';
          for (var oi = 0; oi < row.options.length; oi++) {
            var opt = document.createElement('option');
            opt.value = row.options[oi][0];
            opt.textContent = row.options[oi][1];
            if (settings[row.key] === row.options[oi][0]) opt.selected = true;
            sel.appendChild(opt);
          }
          sel.onchange = function() {
            settings[row.key] = sel.value;
            saveSettings();
            if (row.onSelect) row.onSelect(sel.value);
          };
          el.appendChild(sel);

        } else if (row.type === 'button') {
          var btn = document.createElement('button');
          btn.textContent = row.buttonLabel || 'Run';
          btn.style.cssText = 'background:var(--color-accent-bg);border:1px solid var(--color-accent);border-radius:6px;color:var(--color-accent);padding:5px 12px;font-size:11px;font-family:var(--font-ui);cursor:pointer;transition:background 0.1s;flex-shrink:0;';
          btn.onmouseenter = function() { btn.style.background = 'rgba(var(--color-accent-rgb),0.25)'; };
          btn.onmouseleave = function() { btn.style.background = 'var(--color-accent-bg)'; };
          btn.onclick = function() { if (row.action) row.action(); };
          el.appendChild(btn);
        }

        target.appendChild(el);
    }

    for (var i = 0; i < rows.length; i++) { buildRow(rows[i]); }
    mark.rows = panel.children.length;

    buildKeyboardSection(panel);
    mark.keys = panel.children.length;

    /* Blender section (9.2.0) — not part of the generic rows[] renderer
       above for the same reason Plugins isn't: its content (found/not
       found, version, path) is async (blender-status IPC), and Choose…/
       Auto-detect are actions, not a settings key with a fixed value.
       main.js's blender-status/blender-choose/blender-clear IPC and the
       persisted-choice logic in blender-detect.js already existed; this is
       just the first UI that calls them. */
    var blenderHdr = document.createElement('div');
    blenderHdr.style.cssText = 'font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--color-text-3);margin:22px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--color-border);';
    blenderHdr.textContent = 'Blender (.blend preview)';
    panel.appendChild(blenderHdr);

    var blenderRow = document.createElement('div');
    blenderRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--color-border);gap:8px;';
    var blenderStatusEl = document.createElement('span');
    blenderStatusEl.style.cssText = 'color:var(--color-text-2);font-size:12px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    blenderStatusEl.textContent = 'Checking…';
    blenderStatusEl.title = '';
    blenderRow.appendChild(blenderStatusEl);

    var blenderBtns = document.createElement('div');
    blenderBtns.style.cssText = 'display:flex;gap:6px;flex-shrink:0;';

    function miniBtn(label) {
      var b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'background:transparent;border:1px solid var(--color-border);border-radius:4px;color:var(--color-text-2);padding:4px 8px;font-size:11px;font-family:var(--font-ui);cursor:pointer;transition:background 0.1s;';
      b.onmouseenter = function() { b.style.background = 'var(--color-surface-2)'; };
      b.onmouseleave = function() { b.style.background = 'transparent'; };
      return b;
    }

    function refreshBlenderStatus() {
      if (typeof KanvazBridge === 'undefined' || !KanvazBridge.blenderStatus) {
        blenderStatusEl.textContent = 'Not available in this build';
        return;
      }
      KanvazBridge.blenderStatus().then(function(r) {
        if (!r || !r.ok) { blenderStatusEl.textContent = 'Could not check'; return; }
        if (r.found) {
          var label = (r.custom ? 'Chosen: ' : 'Found: ') + r.path + (r.version ? ' (v' + r.version + ')' : '');
          blenderStatusEl.textContent = label;
          blenderStatusEl.title = r.path;
          clearBtn.style.display = r.custom ? '' : 'none';
        } else if (r.chosenMissing) {
          blenderStatusEl.textContent = 'The Blender you chose can’t be found anymore — choose again or clear it';
          blenderStatusEl.title = '';
          clearBtn.style.display = '';
        } else {
          blenderStatusEl.textContent = 'Not found — .blend files will open as plain file cards';
          blenderStatusEl.title = '';
          clearBtn.style.display = 'none';
        }
      }).catch(function() { blenderStatusEl.textContent = 'Could not check'; });
    }

    var chooseBtn = miniBtn('Choose…');
    chooseBtn.onclick = function() {
      if (typeof KanvazBridge === 'undefined' || !KanvazBridge.blenderChoose) return;
      KanvazBridge.blenderChoose().then(function(r) {
        if (!r) return;
        if (r.canceled) return;
        if (!r.ok) { KanvazUI.toast(r.error || 'Could not use that file', 'error'); return; }
        KanvazUI.toast('Blender set: v' + (r.version || '?'));
        refreshBlenderStatus();
      });
    };
    var clearBtn = miniBtn('Auto-detect');
    clearBtn.title = 'Forget the chosen Blender and go back to searching PATH, the registry and standard install locations';
    clearBtn.style.display = 'none';
    clearBtn.onclick = function() {
      if (typeof KanvazBridge === 'undefined' || !KanvazBridge.blenderClear) return;
      KanvazBridge.blenderClear().then(function(r) {
        KanvazUI.toast(r && r.found ? 'Back to auto-detect — found v' + (r.version || '?') : 'Back to auto-detect — none found');
        refreshBlenderStatus();
      });
    };
    blenderBtns.appendChild(chooseBtn);
    blenderBtns.appendChild(clearBtn);
    blenderRow.appendChild(blenderBtns);
    panel.appendChild(blenderRow);
    refreshBlenderStatus();

    /* Plugins section (4.2.0) — not part of the generic rows[] renderer
       above since its content is async (comes from a scan IPC call) and
       each row needs bespoke controls (enable toggle vs. a consent
       button, Remove). */
    var pluginsHdr = document.createElement('div');
    pluginsHdr.style.cssText = 'font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;color:var(--color-text);margin:16px 0 6px;padding-bottom:5px;border-bottom:1px solid var(--color-border);';
    pluginsHdr.textContent = 'Plugins';
    panel.appendChild(pluginsHdr);

    var pluginsList = document.createElement('div');
    pluginsList.id = 'plugins-list';
    panel.appendChild(pluginsList);
    currentPluginsListEl = pluginsList;
    refreshPluginsList(pluginsList);

    var addPluginBtn = document.createElement('button');
    addPluginBtn.textContent = 'Add a Plugin…';
    addPluginBtn.style.cssText = 'margin-top:8px;width:100%;padding:6px;background:var(--color-accent-bg);border:1px solid var(--color-accent);border-radius:6px;color:var(--color-accent);font-family:var(--font-ui);font-size:12px;cursor:pointer;transition:background 0.1s;';
    addPluginBtn.onmouseenter = function() { addPluginBtn.style.background = 'rgba(var(--color-accent-rgb),0.25)'; };
    addPluginBtn.onmouseleave = function() { addPluginBtn.style.background = 'var(--color-accent-bg)'; };
    addPluginBtn.onclick = function() {
      if (typeof KanvazBridge !== 'undefined' && KanvazBridge.openPluginsFolder) {
        KanvazBridge.openPluginsFolder();
      }
    };
    panel.appendChild(addPluginBtn);

    var browseBtn = document.createElement('button');
    browseBtn.textContent = 'Browse Official Plugins…';
    browseBtn.style.cssText = 'margin-top:6px;width:100%;padding:6px;background:transparent;border:1px solid var(--color-border);border-radius:6px;color:var(--color-text-2);font-family:var(--font-ui);font-size:12px;cursor:pointer;transition:background 0.1s;';
    browseBtn.onmouseenter = function() { browseBtn.style.background = 'var(--color-surface-2)'; };
    browseBtn.onmouseleave = function() { browseBtn.style.background = 'transparent'; };
    browseBtn.onclick = function() { showOfficialPluginsBrowser(); };
    panel.appendChild(browseBtn);

    /* Plugin-registered settings panels (e.g. Theme Creator) — each
       gets its own labeled section and a plain empty container the
       plugin fills in itself via render(container). The header + empty
       container are built and placed here (so ordering in the panel
       stays right after the plugin list / Add button and before About),
       but the actual render(container) calls are deferred until AFTER
       document.body.appendChild(panel) below — see pendingPluginPanelRenders.
       Audit fix: this used to call render(container) immediately, while
       `panel` was still an off-DOM, detached subtree. Any plugin whose
       render() reads layout (getBoundingClientRect/offsetWidth, both 0
       on a detached element) or resolves a CSS custom property via
       getComputedStyle (which can't see :root while disconnected from
       document) — exactly the kind of thing a theme-reading Theme
       Creator plausibly does — would silently get wrong/empty values. */
    var pendingPluginPanelRenders = [];
    if (typeof KanvazPluginAPI !== 'undefined' && KanvazPluginAPI._getAllSettingsPanels) {
      var panels = KanvazPluginAPI._getAllSettingsPanels();
      for (var pi = 0; pi < panels.length; pi++) {
        (function(panelEntry) {
          var hdr = document.createElement('div');
          hdr.style.cssText = 'font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--color-text-3);margin:22px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--color-border);';
          hdr.textContent = panelEntry.def.label;
          panel.appendChild(hdr);

          var container = document.createElement('div');
          panel.appendChild(container);
          pendingPluginPanelRenders.push(panelEntry, container);
        })(panels[pi]);
      }
    }

    /* Advanced — collapsed by default (Developer tools + Reset). A
       casual user shouldn't see an FPS overlay toggle and a reset
       button ahead of anything they'd actually look for; one click
       reveals them for anyone who wants them. About/Shortcuts moved to
       the corner account menu (see sidepanel.js), no longer live here. */
    mark.plugins = panel.children.length;
    var advToggle = document.createElement('button');
    advToggle.style.cssText = 'display:flex;align-items:center;gap:6px;width:100%;background:none;border:none;border-bottom:1px solid var(--color-border);padding:12px 0 6px;margin-top:4px;cursor:pointer;color:var(--color-text);font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;';
    var advChevron = document.createElement('span');
    advChevron.textContent = '▸';
    advChevron.style.cssText = 'display:inline-block;transition:transform 0.12s;font-size:9px;';
    advToggle.appendChild(advChevron);
    var advLabel = document.createElement('span');
    advLabel.textContent = 'Advanced';
    advToggle.appendChild(advLabel);
    panel.appendChild(advToggle);

    var advBody = document.createElement('div');
    advBody.style.cssText = 'display:none;';
    panel.appendChild(advBody);

    var advOpen = false;
    advToggle.onclick = function() {
      advOpen = !advOpen;
      advBody.style.display = advOpen ? '' : 'none';
      advChevron.style.transform = advOpen ? 'rotate(90deg)' : 'rotate(0deg)';
    };

    for (var ai = 0; ai < advancedRows.length; ai++) { buildRow(advancedRows[ai], advBody); }
    if (only) {
      /* Keep only the block that was asked for. The rest is dropped before it is attached. */
      var kids = [].slice.call(panel.children), lo = 0, hi = kids.length;
      if (only === 'keys') { lo = mark.rows; hi = mark.keys; }
      else if (only === 'plugins') { lo = mark.keys; hi = mark.plugins; }
      else if (only === 'advanced') { lo = mark.plugins; hi = kids.length; advBody.style.display = ''; advToggle.style.display = 'none'; }
      for (var ki = 0; ki < kids.length; ki++) if (ki < lo || ki >= hi) panel.removeChild(kids[ki]);
      panel.style.padding = '0';
    }

    container.appendChild(panel);

    /* Now that the panel is attached to the real DOM (inside the side
       panel's content pane), run each plugin settings panel's
       render(container) — getComputedStyle/getBoundingClientRect inside
       a plugin's render() now behave normally. Still individually
       try/catch-wrapped so one broken plugin panel can't break the rest
       of Settings; on failure the container gets a small visible note
       instead of being silently empty (was console-only before). */
    for (var ppi = 0; ppi < pendingPluginPanelRenders.length; ppi += 2) {
      (function(panelEntry, pluginContainer) {
        try {
          panelEntry.def.render(pluginContainer);
        } catch (e) {
          console.error('[Kanvaz Plugin] settings panel "' + panelEntry.id + '" render() failed:', e.message);
          var errNote = document.createElement('div');
          errNote.style.cssText = 'font-size:11px;color:var(--color-red);';
          errNote.textContent = 'This plugin panel failed to load.';
          pluginContainer.appendChild(errNote);
        }
      })(pendingPluginPanelRenders[ppi], pendingPluginPanelRenders[ppi + 1]);
    }
  }

  /* Called by sidepanel.js whenever the panel closes or switches away
     from the Settings section — releases the plugin-list identity guard
     (see refreshPluginsList's own comment on why this matters for an
     in-flight scan). */
  function closeSettingsSection() {
    currentPluginsListEl = null;
  }

  /* ── Plugins (4.2.0) ──
     Add-a-Plugin flow: the button above opens the plugins folder for the
     user to drop a folder into (no manual path-typing). This list
     re-scans on section-open and on window focus (see init() below) so
     a plugin dropped in while Settings is already open picks up as soon
     as the user tabs back — no watcher, no race on a half-finished
     copy, since the file-explorer interaction is always finished by the
     time focus returns here. */

  /* ── The Plugins screen (9.9.2): search, filter chips and sort over the installed plugins. The rows are the
     existing ones (switch, review, remove), so every plugin action keeps working exactly as before. ── */
  function renderPluginsScreen(host) {
    var state = { query: '', filter: 'all', sort: 'name' }, all = [];
    host.innerHTML = '';
    var tools = document.createElement('div'); tools.className = 'pl-tools';
    var search = document.createElement('input'); search.type = 'text'; search.className = 'pl-search'; search.placeholder = 'Search plugins by name or by what they do'; search.setAttribute('aria-label', 'Search plugins');
    search.addEventListener('input', function() { state.query = search.value; draw(); });
    var sort = document.createElement('select'); sort.setAttribute('aria-label', 'Sort plugins');
    var sorts = [['name', 'Sort: Name'], ['state', 'Sort: Needs attention first'], ['version', 'Sort: Version']];
    for (var si = 0; si < sorts.length; si++) { var so = document.createElement('option'); so.value = sorts[si][0]; so.textContent = sorts[si][1]; sort.appendChild(so); }
    sort.addEventListener('change', function() { state.sort = sort.value; draw(); });
    tools.appendChild(search); tools.appendChild(sort);
    var chips = document.createElement('div'); chips.className = 'pl-chips';
    var list = document.createElement('div'); list.className = 'pl-list';
    var note = document.createElement('div'); note.className = 'pl-note';
    var browse = document.createElement('button'); browse.type = 'button'; browse.className = 'sw-btn'; browse.textContent = 'Browse official plugins';
    browse.onclick = function() { showOfficialPluginsBrowser(); };
    var add = document.createElement('button'); add.type = 'button'; add.className = 'sw-btn'; add.textContent = 'Add from a folder';
    add.onclick = function() {
      if (typeof KanvazPluginLoader === 'undefined' || !KanvazPluginLoader.loadUnpacked) { KanvazUI.toast('Not available in this build', 'error'); return; }
      KanvazPluginLoader.loadUnpacked().then(function(r) { if (!r || r.cancelled) return; if (r.ok) { KanvazUI.toast('Loaded "' + r.manifest.name + '"'); reload(); } else KanvazUI.toast(r.error || 'Could not load that folder', 'error'); });
    };
    var acts = document.createElement('div'); acts.className = 'pl-acts'; acts.appendChild(browse); acts.appendChild(add);
    host.appendChild(tools); host.appendChild(chips); host.appendChild(note); host.appendChild(list); host.appendChild(acts);
    currentPluginsListEl = list;
    var FILTERS = [['all', 'All'], ['enabled', 'On'], ['disabled', 'Off'], ['review', 'Needs review'], ['official', 'Official'], ['yours', 'Yours'], ['problems', 'Problems']];
    function draw() {
      var c = KanvazPluginSearch.counts(all);
      chips.innerHTML = '';
      for (var i = 0; i < FILTERS.length; i++) (function(f) {
        if (f[0] !== 'all' && f[0] !== state.filter && !c[f[0] === 'review' ? 'review' : f[0]]) return;
        var b = document.createElement('button'); b.type = 'button'; b.className = 'pl-chip' + (state.filter === f[0] ? ' on' : '');
        b.textContent = f[1] + ' ' + (c[f[0]] === undefined ? '' : c[f[0]]); b.setAttribute('aria-pressed', String(state.filter === f[0]));
        b.onclick = function() { state.filter = f[0]; draw(); };
        chips.appendChild(b);
      })(FILTERS[i]);
      var shown = KanvazPluginSearch.run(all, state);
      list.innerHTML = '';
      note.textContent = all.length ? (state.query || state.filter !== 'all' ? shown.length + (shown.length === 1 ? ' plugin' : ' plugins') + ' match.' : 'Plugins ask before they get any access.') : '';
      if (!shown.length) { var e = document.createElement('div'); e.className = 'sw-empty'; e.textContent = all.length ? 'No plugin matches. Try one word, like theme, export or palette.' : 'No plugins installed yet. Browse the official ones, or add one from a folder.'; list.appendChild(e); return; }
      for (var k = 0; k < shown.length; k++) list.appendChild(buildPluginRow(shown[k], list));
    }
    function reload() {
      if (typeof KanvazBridge === 'undefined' || !KanvazBridge.scanPlugins) return;
      KanvazBridge.scanPlugins().then(function(r) { all = (r && r.ok) ? r.plugins : []; draw(); }).catch(function() {});
    }
    /* A row's own actions call refreshPluginsList(list): point that at this screen. */
    list._kzReload = reload;
    reload();
  }

  function refreshPluginsList(container) {
    if (container && container._kzReload) { container._kzReload(); return; }
    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.scanPlugins) return;
    KanvazBridge.scanPlugins().then(function(result) {
      /* Audit fix (pre-v7.x redesign, still holds): a naive
         `!container.parentNode` check doesn't reliably catch "the
         Settings section moved on while this scan was in flight" —
         comparing identity against the current currentPluginsListEl
         (reset to null by closeSettingsSection(), reassigned to a
         fresh element by the next renderSettingsInto()) correctly
         detects both cases: the side panel closed entirely, or
         switched to a different section and back before this older
         scan resolved. */
      if (container !== currentPluginsListEl) return;
      container.innerHTML = '';
      var plugins = (result && result.ok) ? result.plugins : [];
      if (!plugins.length) {
        var empty = document.createElement('div');
        empty.style.cssText = 'font-size:11px;color:var(--color-text-3);padding:6px 0;';
        empty.textContent = 'No plugins installed yet.';
        container.appendChild(empty);
        return;
      }
      for (var i = 0; i < plugins.length; i++) {
        container.appendChild(buildPluginRow(plugins[i], container));
      }
    }).catch(function() {});
  }

  function buildPluginRow(plugin, listContainer) {
    var row = document.createElement('div');
    row.style.cssText = 'padding:8px 0;border-bottom:1px solid var(--color-border);';

    if (!plugin.valid) {
      var nameEl = document.createElement('div');
      nameEl.style.cssText = 'font-size:12px;color:var(--color-text-2);';
      nameEl.textContent = plugin.folder;
      var reasonEl = document.createElement('div');
      reasonEl.style.cssText = 'font-size:11px;color:var(--color-red);margin-top:2px;';
      reasonEl.textContent = 'Invalid: ' + plugin.reason;
      row.appendChild(nameEl);
      row.appendChild(reasonEl);
      return row;
    }

    var top = document.createElement('div');
    top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';

    var info = document.createElement('div');
    info.style.cssText = 'font-size:12px;color:var(--color-text);';
    info.textContent = plugin.manifest.name + ': v' + plugin.manifest.version;
    top.appendChild(info);

    if (plugin.needsConsent) {
      var reviewBtn = document.createElement('button');
      reviewBtn.textContent = 'Review & Enable';
      reviewBtn.style.cssText = 'background:var(--color-accent-bg);border:1px solid var(--color-accent);border-radius:4px;color:var(--color-accent);padding:3px 8px;font-size:11px;font-family:var(--font-ui);cursor:pointer;flex-shrink:0;';
      /* Calls straight through to the main process, which re-reads this
         plugin's manifest itself and shows a native OS dialog — the
         renderer never constructs the consent prompt or decides what
         permissions are being requested (see the security note in
         main.js's plugins-review-and-enable handler). */
      reviewBtn.onclick = function() {
        reviewBtn.disabled = true;
        KanvazBridge.reviewAndEnablePlugin(plugin.folder).then(function(result) {
          reviewBtn.disabled = false;
          if (result && result.ok && result.approved) {
            refreshPluginsList(listContainer);
            if (typeof KanvazPluginLoader !== 'undefined') {
              KanvazPluginLoader.loadEnabledPlugins();
            }
          } else if (result && !result.ok) {
            KanvazUI.toast(result.error || 'Could not review this plugin', 'error');
          }
          /* result.ok && !result.approved just means the user clicked
             Cancel on the native dialog — nothing to do. */
        });
      };
      top.appendChild(reviewBtn);
    } else {
      var track = document.createElement('div');
      track.style.cssText = 'position:relative;width:34px;height:18px;border-radius:9px;cursor:pointer;transition:background 0.2s;background:' + (plugin.enabled ? 'var(--color-accent)' : 'var(--color-border-2)') + ';flex-shrink:0;';
      var thumb = document.createElement('div');
      thumb.style.cssText = 'position:absolute;top:2px;left:' + (plugin.enabled ? '16px' : '2px') + ';width:14px;height:14px;border-radius:50%;background:#fff;transition:left 0.2s;';
      track.appendChild(thumb);
      track.onclick = function() {
        var newEnabled = !plugin.enabled;
        KanvazBridge.setPluginEnabled(plugin.manifest.id, newEnabled).then(function(result) {
          refreshPluginsList(listContainer);
          if (result && !result.ok) {
            KanvazUI.toast(result.error || 'Could not update this plugin', 'error');
          } else if (newEnabled && typeof KanvazPluginLoader !== 'undefined') {
            KanvazPluginLoader.loadEnabledPlugins();
          } else if (!newEnabled) {
            KanvazUI.toast('Disabled: takes effect after restart', 'success');
          }
        });
      };
      top.appendChild(track);
    }

    row.appendChild(top);

    if (plugin.manifest.author) {
      var authorEl = document.createElement('div');
      authorEl.style.cssText = 'font-size:10px;color:var(--color-text-3);margin-top:2px;';
      authorEl.textContent = 'by ' + plugin.manifest.author;
      row.appendChild(authorEl);
    }

    var removeBtn = document.createElement('button');
    removeBtn.textContent = 'Remove';
    removeBtn.style.cssText = 'margin-top:4px;background:none;border:none;color:var(--color-text-3);font-size:10px;font-family:var(--font-ui);cursor:pointer;padding:0;text-decoration:underline;';
    removeBtn.onclick = function() {
      KanvazUI.showDialog(
        'Remove plugin?',
        'Remove "' + plugin.manifest.name + '"? This deletes its folder from disk.',
        [
          { label: 'Cancel', cls: 'primary' },
          { label: 'Remove', cls: 'danger', action: function() {
            KanvazBridge.removePlugin(plugin.folder, plugin.manifest.id).then(function() {
              refreshPluginsList(listContainer);
            });
          } }
        ]
      );
    };
    row.appendChild(removeBtn);

    return row;
  }

  /* ── Browse Official Plugins (4.4.0) ──
     One deliberate network call (see main.js's catalog-fetch handler —
     same disclosure discipline as Check for Updates), fired only when
     this button is clicked. Overlay built lazily on first open, same
     inline-cssText pattern as the Command Palette / search bar / opacity
     picker rather than a permanent DOM fixture. */
  function showOfficialPluginsBrowser() {
    /* Audit fix: a double-click (or open/close/reopen in quick
       succession, before the previous overlay's own close() finished
       removing it) used to stack a second full-screen overlay on top of
       the first — closing the front one left the first still sitting
       underneath, looking like the dialog didn't actually close, and
       two independent "Install" buttons for the same entry could fire
       concurrently. A fixed id + an early return if one's already open
       is simpler and safer than trying to track open/close state. */
    var existing = document.getElementById('official-plugins-overlay');
    if (existing) return;

    var overlay = document.createElement('div');
    overlay.id = 'official-plugins-overlay';
    overlay.style.cssText = [
      /* z-index raised same as .modal-overlay/#shortcuts-overlay — see
         either's own comment for the #startup-screen stacking bug this
         closes (this one's only reachable from Settings, itself behind
         the Home Screen, so lower real-world impact, but consistent). */
      'position:fixed', 'inset:0', 'background:var(--color-overlay)',
      'z-index:99999', 'display:flex', 'align-items:center',
      'justify-content:center'
    ].join(';');
    overlay.onclick = function(e) { if (e.target === overlay) close(); };

    var panel = document.createElement('div');
    panel.style.cssText = [
      'width:420px', 'max-width:90vw', 'max-height:70vh', 'overflow-y:auto',
      'background:var(--color-surface)', 'border:1px solid var(--color-border-2)',
      'border-radius:var(--radius-lg)', 'box-shadow:0 16px 48px var(--color-shadow)',
      'padding:20px', 'animation:about-card-in 0.15s cubic-bezier(0.16,1,0.3,1)'
    ].join(';');
    panel.onclick = function(e) { e.stopPropagation(); };

    var title = document.createElement('div');
    title.style.cssText = 'font-size:14px;font-weight:600;color:var(--color-text);margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;';
    var titleText = document.createElement('span');
    titleText.textContent = 'Official Plugins';
    title.appendChild(titleText);
    var closeX = document.createElement('button');
    closeX.innerHTML = '&times;';
    closeX.style.cssText = 'background:none;border:none;cursor:pointer;color:var(--color-text-3);font-size:16px;padding:0;line-height:1;';
    closeX.onclick = function() { close(); };
    title.appendChild(closeX);
    panel.appendChild(title);

    var sub = document.createElement('div');
    sub.style.cssText = 'font-size:11px;color:var(--color-text-3);margin-bottom:14px;';
    sub.textContent = 'Fetched once, just now, from Kanvaz’s own GitHub repo — the only network call this makes.';
    panel.appendChild(sub);

    var listEl = document.createElement('div');
    listEl.textContent = 'Loading…';
    listEl.style.cssText = 'font-size:12px;color:var(--color-text-3);';
    panel.appendChild(listEl);

    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    function close() {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }

    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.fetchOfficialCatalog) {
      listEl.textContent = 'Not available in this build.';
      return;
    }

    KanvazBridge.fetchOfficialCatalog().then(function(result) {
      if (!result || !result.ok) {
        listEl.textContent = 'Could not fetch the catalog' + (result && result.error ? ': ' + result.error : '.');
        return;
      }
      var installedIds = {};
      if (typeof KanvazPluginLoader !== 'undefined') {
        var scanned = KanvazPluginLoader.getLastScanResult() || [];
        for (var s = 0; s < scanned.length; s++) {
          if (scanned[s].valid) installedIds[scanned[s].manifest.id] = true;
        }
      }

      listEl.textContent = '';
      listEl.style.color = '';
      var catalog = result.catalog || [];
      if (!catalog.length) {
        listEl.textContent = 'No official plugins listed right now.';
        return;
      }

      for (var i = 0; i < catalog.length; i++) {
        (function(entry) {
          var row = document.createElement('div');
          row.style.cssText = 'padding:10px 0;border-bottom:1px solid var(--color-border);';

          var top = document.createElement('div');
          top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';

          var name = document.createElement('div');
          name.style.cssText = 'font-size:12px;color:var(--color-text);font-weight:500;';
          name.textContent = entry.name + ': v' + entry.version;
          top.appendChild(name);

          var alreadyIn = !!installedIds[entry.id];
          var installBtn = document.createElement('button');
          installBtn.textContent = alreadyIn ? 'Installed' : 'Install';
          installBtn.disabled = alreadyIn;
          installBtn.style.cssText = 'background:' + (alreadyIn ? 'transparent' : 'var(--color-accent-bg)') + ';border:1px solid ' + (alreadyIn ? 'var(--color-border)' : 'var(--color-accent)') + ';border-radius:4px;color:' + (alreadyIn ? 'var(--color-text-3)' : 'var(--color-accent)') + ';padding:3px 10px;font-size:11px;font-family:var(--font-ui);cursor:' + (alreadyIn ? 'default' : 'pointer') + ';flex-shrink:0;';
          if (!alreadyIn) {
            installBtn.onclick = function() {
              installBtn.disabled = true;
              installBtn.textContent = 'Installing…';
              KanvazBridge.installFromCatalog(entry).then(function(res) {
                if (res && res.ok) {
                  installBtn.textContent = 'Installed';
                  KanvazUI.toast(entry.name + ' installed — review & enable it below', 'success');
                  if (currentPluginsListEl) refreshPluginsList(currentPluginsListEl);
                  /* Audit fix: refreshPluginsList() above does its OWN
                     independent KanvazBridge.scanPlugins() call to
                     render the Settings plugin list — it does NOT
                     update KanvazPluginLoader's cached lastScanResult,
                     which is what THIS browser's installedIds map reads
                     from (see below). Without also calling this, a
                     plugin installed just now still shows a clickable
                     "Install" button (inviting a redundant re-download)
                     if the user closes and reopens Browse Official
                     Plugins before enabling anything else in the
                     meantime. */
                  if (typeof KanvazPluginLoader !== 'undefined') KanvazPluginLoader.loadEnabledPlugins();
                } else {
                  installBtn.disabled = false;
                  installBtn.textContent = 'Install';
                  KanvazUI.toast((res && res.error) || 'Install failed', 'error');
                }
              }).catch(function() {
                installBtn.disabled = false;
                installBtn.textContent = 'Install';
                KanvazUI.toast('Install failed', 'error');
              });
            };
          }
          top.appendChild(installBtn);
          row.appendChild(top);

          if (entry.description) {
            var desc = document.createElement('div');
            desc.style.cssText = 'font-size:11px;color:var(--color-text-3);margin-top:3px;line-height:1.4;';
            desc.textContent = entry.description;
            row.appendChild(desc);
          }

          if (entry.permissions && entry.permissions.length) {
            /* Plain permission-string list, not the friendlier prose the
               real consent dialog shows — that prose (describePermissions())
               only exists main-process-side (plugin-loader.js) and is
               generated fresh from the plugin's OWN manifest at approval
               time, never from anything the renderer fetched over the
               network. This is just a heads-up before installing, not a
               substitute for that real consent step, which still happens
               afterward via the normal Review & Enable flow below. */
            var perms = document.createElement('div');
            perms.style.cssText = 'font-size:10px;color:var(--color-text-3);margin-top:3px;';
            perms.textContent = 'Requests: ' + entry.permissions.join(', ');
            row.appendChild(perms);
          }

          listEl.appendChild(row);
        })(catalog[i]);
      }
    }).catch(function(e) {
      listEl.textContent = 'Could not fetch the catalog: ' + e.message;
    });
  }

  /* ── About screen ── */

  /* ── Check for updates ──
     One of a small, fixed set of user-clicked network calls in Kanvaz (see
     SECURITY.md for the full list — Browse Official Plugins and a URL
     card's own "Fetch preview" button are the others). Fires only when the
     user clicks the button in the About screen — never automatically, never
     on startup.

     This kicks off main.js's real electron-updater check and stops there —
     it used to also run its own separate GitHub-API fetch() in parallel,
     which is what actually answered fast while the real check could still
     be hanging silently for up to a minute behind it (see main.js's
     'Usability fix' comment on wireAutoUpdaterEvents). Every outcome now
     comes back over IPC (app.js's 'checking-for-update' / 'update-available'
     / 'update-not-available' / 'update-unsupported' / 'update-error'
     handlers own #about-update-status and re-enabling the button), bounded
     by main.js's own 15s ceiling — so "Checking…" always resolves to
     something within a few seconds, never a surprise dialog minutes later. */
  function checkForUpdates(btn) {
    var status = document.getElementById('about-update-status');
    if (!status) return;
    if (btn) btn.disabled = true;
    status.style.color = 'var(--color-text-3)';
    status.textContent = 'Checking…';

    if (typeof KanvazBridge !== 'undefined' && KanvazBridge.checkForUpdates) {
      KanvazBridge.checkForUpdates();
    } else {
      status.textContent = "Updates aren't available in this build";
      if (btn) btn.disabled = false;
    }
  }

  /* About: a drafting-desk title block. Left: logo, name, version and the update line. Right: build facts and credits.
     Under them a release tape, one tick per minor version, with a note for each major (hover or arrow keys). Every
     value is read from the running app, nothing is typed in by hand except the release notes below. */

  /* The one-line download bar inside About: text, then a ruler-thin line that fills as the file arrives. app.js calls
     this on every progress event and About calls it when it opens mid-download. */
  window.kzRenderAboutProgress = function(info) {
    var st = document.getElementById('about-update-status');
    if (!st || typeof KanvazUpdateFormat === 'undefined') return;
    var pct = KanvazUpdateFormat.percent(info || {});
    var textEl = st.querySelector('.about-dl-text'), fill = st.querySelector('.upd-line i');
    if (!textEl || !fill) {
      st.innerHTML = '<div class="about-dl-text"></div><div class="upd-line" role="progressbar" aria-label="Update download" aria-valuemin="0" aria-valuemax="100"><i></i></div>';
      textEl = st.querySelector('.about-dl-text'); fill = st.querySelector('.upd-line i');
    }
    var line = KanvazUpdateFormat.line(info || {});
    textEl.textContent = 'Downloading ' + pct + '%' + (line ? ', ' + line : '');
    fill.style.transform = 'scaleX(' + (pct / 100) + ')';
    st.querySelector('.upd-line').setAttribute('aria-valuenow', String(pct));
  };

  function aboutPlatform() {
    var ua = navigator.userAgent || '', el = /Electron\/(\d+)/.exec(ua);
    var os = /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
    return { engine: el ? 'Electron ' + el[1] : 'Chromium', os: os };
  }

  function showAbout() {
    var existing = document.getElementById('about-screen');
    if (existing) { existing.parentNode.removeChild(existing); return; }

    var overlay = document.createElement('div');
    overlay.id = 'about-screen';
    overlay.className = 'modal-overlay';

    var box = document.createElement('div');
    box.className = 'ab-win';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'About Kanvaz');

    var appVersion = (typeof KanvazBoards !== 'undefined' && KanvazBoards.getVersion) ? KanvazBoards.getVersion() : '';
    var plat = aboutPlatform();

    box.innerHTML =
      '<div class="ab-hd"><h2>About Kanvaz</h2>' +
        '<button type="button" class="ab-x" id="about-close" aria-label="Close">×</button></div>' +
      '<div class="ab-rule"></div>' +
      '<div class="ab-main">' +
        '<div class="ab-l">' +
          '<img class="ab-logo" src="../assets/icons/icon-256.png" alt="" width="104" height="104">' +
          '<h1>Kanvaz</h1>' +
          '<div class="ab-tag">A reference board for creative artists.</div>' +
          '<div class="ab-ver">Version <b>' + appVersion + '</b></div>' +
          '<div class="ab-upd"><div id="about-update-status" class="about-update-status" role="status"></div></div>' +
        '</div>' +
        '<div class="ab-r">' +
          '<div class="ab-sh">What it is</div>' +
          '<dl class="ab-tb"><dt>For</dt><dd>Reference boards for artists: pictures, GIFs, video, audio, 3D models and PDFs on one canvas</dd>' +
          '<dt>Offline</dt><dd>No account and no tracking. Your boards are files on this computer</dd>' +
          '<dt>Licence</dt><dd>MIT, free and open source</dd></dl>' +
          '<div class="ab-sh">This copy</div>' +
          '<dl class="ab-tb"><dt>Engine</dt><dd>' + plat.engine + '</dd><dt>Platform</dt><dd>' + plat.os + '</dd></dl>' +
        '</div>' +
      '</div>' +
      '<div class="ab-foot" id="about-foot"></div>';

    var foot = box.querySelector('#about-foot');
    function mkBtn(label, cls, fn) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ab-btn' + (cls ? ' ' + cls : ''); b.textContent = label; b.onclick = fn;
      return b;
    }
    function ext(url) {
      return function() {
        if (typeof KanvazUI !== 'undefined' && KanvazUI.confirmExternalLink) KanvazUI.confirmExternalLink(url);
        else KanvazBridge.openExternal(url);
      };
    }
    var updateBtn = mkBtn('Check for updates', 'primary', function() { checkForUpdates(updateBtn); });
    updateBtn.id = 'about-update-btn';   /* looked up by app.js's global update-event handlers, which may fire after this screen is rebuilt */
    updateBtn.title = 'Checks GitHub for a newer release. A user-clicked network request, never automatic. See SECURITY.md for every network call Kanvaz can make.';
    box.querySelector('.ab-upd').appendChild(updateBtn);
    foot.appendChild(mkBtn('GitHub', 'link', ext('https://github.com/p4inz-code/kanvaz')));
    foot.appendChild(mkBtn('Discord', 'link', ext('https://discord.gg/8UKt8s5FbW')));
    foot.appendChild(mkBtn('Keyboard shortcuts', 'link', function() {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      showShortcuts();
    }));
    var sp = document.createElement('span'); sp.className = 'ab-sp'; foot.appendChild(sp);
    var copyBtn = mkBtn('Copy version info', 'link', function() {
      var txt = 'Kanvaz ' + appVersion + ', ' + plat.engine + ', ' + plat.os;
      try { navigator.clipboard.writeText(txt); copyBtn.textContent = 'Copied'; setTimeout(function() { copyBtn.textContent = 'Copy version info'; }, 1600); } catch (e) {}
    });
    foot.appendChild(copyBtn);

    function close() { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); document.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    document.addEventListener('keydown', onKey, true);
    box.querySelector('#about-close').onclick = close;
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    overlay.onclick = function(e) { if (e.target === overlay) close(); };
    /* If an update is already downloading, show its bar at once instead of waiting for the next progress event. */
    if (window.KanvazLastUpdateProgress && typeof window.kzRenderAboutProgress === 'function') window.kzRenderAboutProgress(window.KanvazLastUpdateProgress);
    updateBtn.focus();
  }

  /* ── Shortcuts overlay ── */

  /* Direct feedback: every shortcut in this app already WORKS with Cmd
     on Mac — shortcuts.js's dispatcher treats `e.ctrlKey || e.metaKey`
     as one "ctrl" concept everywhere (canvas.js's Ctrl+Scroll fine-zoom
     was the one exception, fixed separately) — but this list and the
     Command Palette's own shortcut column both hard-coded the literal
     word "Ctrl" regardless of platform, so a Mac user reading the help
     text sees the wrong modifier name for a key that actually works.
     Display-only fix: swap the word for the Mac symbol at render time,
     never touching the data (every group above stays written the
     Windows/Linux way, which is still the majority of this app's
     users) or the actual key-handling logic (already correct). */
  function isMacPlatform() {
    return /Mac/.test(navigator.platform || '') || /Macintosh/.test(navigator.userAgent || '');
  }

  function macifyShortcutLabel(label) {
    if (typeof KanvazPlatform !== 'undefined') return KanvazPlatform.label(label);
    if (!isMacPlatform()) return label;
    return label.replace(/Ctrl/g, '⌘').replace(/Alt/g, '⌥').replace(/Shift/g, '⇧');
  }

  function showShortcuts() {
    var existing = document.getElementById('shortcuts-overlay');
    if (existing) { existing.parentNode.removeChild(existing); return; }

    var overlay = document.createElement('div');
    overlay.id = 'shortcuts-overlay';
    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      'background:var(--color-overlay)',
      /* Live-audit catch: same #startup-screen (z-index:99998)
         stacking bug as .modal-overlay's own fix right above this
         file's About screen — the Home Screen has its own visible
         "Show Shortcuts" link, so this was reachable and invisible at
         the same time. Raised to match. */
      'z-index:99999',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      /* Polish fix: matches the same modal-overlay-in fade every other
         full-screen overlay (About, Dialog) now uses, instead of
         popping in instantly. */
      'animation:modal-overlay-in 0.15s ease-out'
    ].join(';');

    var box = document.createElement('div');
    box.style.cssText = [
      'background:var(--color-surface)',
      'border:1px solid var(--color-border-2)',
      /* Polish fix: was a one-off 12px — every other floating panel/
         modal in the app now standardizes on --radius-lg (10px). */
      'border-radius:var(--radius-lg)',
      'padding:24px 28px',
      /* Live-audit catch: 480px total, split into 3 grid columns with
         24px gaps, left barely ~125px per column — nowhere near enough
         for entries like "Ctrl+drag / V" next to "Box-select multiple
         cards (V toggles the mode, Esc exits)", which wrapped across
         5+ cramped lines and forced a horizontal scrollbar just to see
         the third column. Invisible until this same audit fixed the
         overlay's z-index (it was rendering behind the Home Screen
         entirely before that) — nobody could have caught this layout
         issue while the whole thing was hidden. min() keeps it from
         overflowing a genuinely small window instead of hard-coding a
         bigger fixed width. */
      'width:min(760px, 90vw)',
      'max-height:80vh',
      'overflow-y:auto',
      'box-shadow:0 16px 48px var(--color-shadow)',
      'animation:about-card-in 0.2s cubic-bezier(0.16,1,0.3,1)'
    ].join(';');

    var title = document.createElement('div');
    title.style.cssText = 'font-size:15px;font-weight:600;color:var(--color-text);margin-bottom:16px;';
    title.textContent = 'Keyboard shortcuts';
    box.appendChild(title);

    var groups = [
      {
        name: 'Canvas',
        items: [
          ['Scroll',           'Zoom in / out'],
          ['Ctrl + Scroll',    'Fine zoom'],
          ['Middle mouse',     'Pan'],
          ['Ctrl + middle-drag','Zoom with no scroll wheel (drawing tablet)'],
          ['Space + drag',     'Pan'],
          ['Alt + drag',       'Pan (works over cards too, Maya-style)'],
          ['0',                'Reset zoom'],
          ['+ / -',            'Zoom step'],
          ['F',                'Fit all cards'],
          ['Shift + F',        'Zoom to selection (fits everything if nothing is selected)'],
          ['Ctrl + 1..9',      'Save current view to a numbered bookmark (session only)'],
          ['1..9',             'Jump to a saved view bookmark'],
          ['Shift + I',        'Isolate View — hide everything but the selection (Escape to exit too)'],
          ['Shift + L',        'Show / hide the Layers panel (plain L switches theme)'],
          /* Audit fix: this row used to unconditionally say "New note",
             but doubleClickCreatesNote defaults to false (see settings
             default above) — for most users double-clicking the canvas
             does nothing, so an unqualified claim here is actively
             wrong for the common case. */
          ['Dbl-click canvas', 'New note (if enabled in Settings)'],
          ['Ctrl+F or /',      'Search']
        ]
      },
      {
        name: 'Cards',
        items: [
          ['Click',      'Select card'],
          ['Ctrl+A',     'Select all'],
          ['Ctrl+drag / V', 'Box-select multiple cards (V toggles the mode, Esc exits)'],
          ['Drag',       'Move card'],
          ['Arrow keys', 'Nudge 1px'],
          ['Shift+Arrow','Nudge 10px'],
          ['Delete',     'Delete card'],
          ['Ctrl+D',     'Duplicate'],
          ['Ctrl+C / Ctrl+X / Ctrl+V', 'Copy, cut and paste cards'],
          ['Ctrl+G',     'Group selected cards (2+)'],
          ['Ctrl+Shift+G', 'Ungroup'],
          ['P',          'Pin / unpin'],
          ['A',          'Annotate'],
          ['H',          'Hide annotations'],
          ['C',          'Connections'],
          ['E',          'Properties']
        ]
      },
      {
        name: 'File',
        items: [
          ['Ctrl+S',       'Save board'],
          ['Ctrl+Shift+S', 'Save as'],
          ['Ctrl+O',       'Open board'],
          ['Ctrl+Z',       'Undo'],
          ['Ctrl+Y',       'Redo']
        ]
      },
      {
        name: 'View',
        items: [
          ['M',           'Board \u2194 Map view'],
          ['Ctrl+H',      'Home Screen \u2194 Board'],
          ['L',           'Light \u2194 Dark theme'],
          ['S',           'Settings'],
          ['I',           'About'],
          ['Ctrl+Shift+T', 'Top Mode \u2014 force always-on-top, auto-hide chrome, and close the side panel (session only)'],
          ['Ctrl+Shift+L', 'MoodLock \u2014 isolate the selection and hide every toolbar (Esc or the corner lock to leave)'],
          ['Left / Right', 'While MoodLock is on: previous / next reference'],
          ['?',           'This screen'],
          ['Esc',         'Deselect / close']
        ]
      }
    ];

    /* Rows whose key is rebindable read the live binding from the registry, so a rebind can
       never leave this screen stale. Rows not listed here are not rebindable (mouse, text editing,
       Map View, Scratch Board) and stay as written. */
    var LIVE = {
      '0': ['core.zoomReset'], '+ / -': ['core.zoomIn', 'core.zoomOut'], 'F': ['core.zoomFit'],
      'Shift + F': ['core.zoomToSelection'], 'Ctrl + 1..9': ['core.bookmarkSave1'], '1..9': ['core.bookmarkRecall1'],
      'Shift + I': ['core.isolate'], 'Shift + L': ['core.layers'], 'Ctrl+F or /': ['core.search', 'core.quickSearch'],
      'Ctrl+A': ['core.selectAll'], 'Delete': ['core.deleteSelected'], 'Ctrl+D': ['core.duplicateSelected'],
      'Ctrl+G': ['core.group'], 'Ctrl+Shift+G': ['core.ungroup'], 'P': ['core.togglePin'], 'A': ['core.annotate'],
      'H': ['core.toggleAnnotations'], 'C': ['core.connections'], 'E': ['core.properties'],
      'Arrow keys': ['core.nudgeLeft', 'core.nudgeRight', 'core.nudgeUp', 'core.nudgeDown'],
      'Shift+Arrow': ['core.nudgeFarLeft', 'core.nudgeFarRight', 'core.nudgeFarUp', 'core.nudgeFarDown'],
      'Ctrl+S': ['core.saveBoard'], 'Ctrl+Shift+S': ['core.saveBoardAs'], 'Ctrl+O': ['core.openBoard'],
      'Ctrl+Z': ['core.undo'], 'Ctrl+Y': ['core.redo'], 'M': ['core.mapView'], 'Ctrl+H': ['core.homeScreen'],
      'L': ['core.toggleTheme'], 'S': ['core.settings'], 'I': ['core.about'], 'Ctrl+Shift+T': ['core.topMode'],
      'Ctrl+Shift+L': ['core.moodLock'], 'Left / Right': ['moodlock.prev', 'moodlock.next'],
      '?': ['core.help'], 'Esc': ['core.escape']
    };
    function liveLabel(ids, fallback) {
      if (typeof KanvazShortcuts === 'undefined') return fallback;
      var out = [];
      for (var li = 0; li < ids.length; li++) {
        var l = KanvazShortcuts.labelFor(ids[li]);
        if (ids[li].indexOf('core.bookmark') === 0) l = l.replace(/1$/, '1..9');
        if (l && out.indexOf(l) === -1) out.push(l);
      }
      return out.length ? out.join(' / ') : fallback;
    }
    for (var lg = 0; lg < groups.length; lg++) {
      for (var lr = 0; lr < groups[lg].items.length; lr++) {
        var liveIds = LIVE[groups[lg].items[lr][0]];
        if (liveIds) groups[lg].items[lr][0] = liveLabel(liveIds, groups[lg].items[lr][0]);
        else if (groups[lg].items[lr][0] === 'Ctrl+drag / V') groups[lg].items[lr][0] = 'Ctrl+drag / ' + liveLabel(['core.marquee'], 'V');
      }
    }

    /* Polish: "polish about and shortcuts section pg" — the list grew
       past 25 entries across this session's additions (Ctrl+H, etc.)
       with no way to jump straight to one. A plain client-side filter,
       same "type to narrow" habit the search bar and Command Palette
       already train. */
    var filterInput = document.createElement('input');
    filterInput.type = 'text';
    filterInput.placeholder = 'Filter shortcuts…';
    filterInput.style.cssText = 'width:100%;box-sizing:border-box;padding:7px 10px;margin-bottom:14px;background:var(--color-surface-2);border:1px solid var(--color-border-2);border-radius:6px;color:var(--color-text);font-family:var(--font-ui);font-size:12px;outline:none;';
    box.appendChild(filterInput);

    var allRows = [];

    var cols = document.createElement('div');
    cols.style.cssText = 'display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px 24px;';

    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      var col = document.createElement('div');

      var groupTitle = document.createElement('div');
      groupTitle.style.cssText = 'font-size:11px;color:var(--color-text-3);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;';
      groupTitle.textContent = group.name;
      col.appendChild(groupTitle);

      for (var r = 0; r < group.items.length; r++) {
        var row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid var(--color-border);gap:8px;';

        var keyEl = document.createElement('span');
        keyEl.style.cssText = 'font-family:var(--font-mono);font-size:11px;color:var(--color-text-2);background:var(--color-surface-2);border:1px solid var(--color-border-2);border-radius:3px;padding:1px 5px;white-space:nowrap;flex-shrink:0;';
        keyEl.textContent = macifyShortcutLabel(group.items[r][0]);

        var descEl = document.createElement('span');
        descEl.style.cssText = 'font-size:12px;color:var(--color-text-3);text-align:right;';
        descEl.textContent = group.items[r][1];

        row.appendChild(keyEl);
        row.appendChild(descEl);
        col.appendChild(row);
        allRows.push({ el: row, col: col, text: (group.items[r][0] + ' ' + group.items[r][1]).toLowerCase() });
      }

      cols.appendChild(col);
    }

    box.appendChild(cols);

    var noResults = document.createElement('div');
    noResults.style.cssText = 'display:none;text-align:center;color:var(--color-text-3);font-size:12px;padding:16px 0;';
    noResults.textContent = 'No shortcuts match.';
    box.appendChild(noResults);

    filterInput.addEventListener('input', function() {
      var q = filterInput.value.trim().toLowerCase();
      var colHasVisible = new Map();
      for (var ri = 0; ri < allRows.length; ri++) {
        var match = !q || allRows[ri].text.indexOf(q) !== -1;
        allRows[ri].el.hidden = !match;
        if (match) colHasVisible.set(allRows[ri].col, true);
      }
      var anyVisible = false;
      var colEls = cols.children;
      for (var ci = 0; ci < colEls.length; ci++) {
        var visible = colHasVisible.get(colEls[ci]) || false;
        colEls[ci].style.display = visible ? '' : 'none';
        if (visible) anyVisible = true;
      }
      noResults.style.display = anyVisible ? 'none' : '';
    });

    var closeBtn = document.createElement('button');
    closeBtn.textContent = 'Close';
    closeBtn.style.cssText = 'margin-top:20px;padding:7px 20px;background:var(--color-surface-2);border:1px solid var(--color-border-2);border-radius:6px;color:var(--color-text-2);font-family:var(--font-ui);font-size:12px;cursor:pointer;display:block;margin-left:auto;';
    closeBtn.onclick = function() {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    box.appendChild(closeBtn);

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    overlay.onclick = function(e) {
      if (e.target === overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
  }

  /* ── First run welcome ── */

  function showFirstRunIfNeeded() {
    KanvazBridge.firstRunCheck().then(function(result) {
      if (!result || result.done) return;
      doShowFirstRun();
    }).catch(function(e) {
      console.warn('[Kanvaz] firstRunCheck IPC failed:', e);
    });
  }

  function doShowFirstRun() {

    var overlay = document.createElement('div');
    overlay.id = 'first-run';
    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      /* Polish fix: was a bespoke near-opaque rgba() unique to this one
         screen, not even matching --color-overlay's alpha model. This
         is a new user's very first impression of the app — it should
         look like it belongs to the same design system as every other
         overlay, not a one-off. */
      'background:var(--color-overlay)',
      'z-index:99999',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'animation:modal-overlay-in 0.15s ease-out'
    ].join(';');

    var box = document.createElement('div');
    box.style.cssText = [
      'background:var(--color-surface)',
      'border:1px solid var(--color-border-2)',
      'border-radius:var(--radius-lg)',
      'padding:36px 32px',
      'width:360px',
      'text-align:center',
      'box-shadow:0 24px 64px var(--color-shadow)',
      'animation:about-card-in 0.2s cubic-bezier(0.16,1,0.3,1)'
    ].join(';');

    /* Audit fix: this tip used to unconditionally say "Double-click /
       Create a sticky note anywhere on the canvas" — but
       doubleClickCreatesNote defaults to false (see ui.js settings
       schema), so a brand-new user following this exact first-run tip
       would double-click and see nothing happen. Mirror the same
       settings-aware branching already used for the empty-canvas hint
       text above, so first-run only ever describes what will actually
       occur. */
    var firstRunSettings = (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : null;
    var secondTipRow = (firstRunSettings && firstRunSettings.doubleClickCreatesNote)
      ? '<div><div style="font-size:13px;color:var(--color-text);margin-bottom:2px;">Double-click</div><div style="font-size:12px;color:var(--color-text-3);">Create a sticky note anywhere on the canvas</div></div>'
      : '<div><div style="font-size:13px;color:var(--color-text);margin-bottom:2px;">Right-click</div><div style="font-size:12px;color:var(--color-text-3);">Open the canvas menu to add a note or reference</div></div>';

    box.innerHTML = [
      '<svg width="52" height="52" viewBox="0 0 18 18" fill="none" style="margin-bottom:16px;">',
        '<rect x="2" y="6" width="12" height="9" rx="2" fill="#2A2A35"/>',
        '<rect x="3" y="4" width="12" height="9" rx="2" fill="#1A1A22" stroke="#2E2E3A" stroke-width="0.5"/>',
        '<rect x="4" y="2" width="12" height="9" rx="2" fill="#DCDCE8"/>',
        '<circle cx="14" cy="3" r="2" fill="#4A9EFF"/>',
      '</svg>',
      '<div style="font-size:24px;font-weight:700;color:var(--color-text);margin-bottom:6px;">Welcome to Kanvaz</div>',
      '<div style="font-size:14px;color:var(--color-text-3);margin-bottom:28px;line-height:1.6;">Collect, connect, and understand your references — all offline.</div>',
      '<div style="text-align:left;margin-bottom:24px;">',
        /* Polish fix: the drop/double-click tip icons were raw Unicode
           glyphs (⬇, ✱) standing in front of what's otherwise an
           all-vector, hand-drawn stroke-icon UI (see index.html's
           toolbar icons — stroke-width:1.5, currentColor). Replaced
           with small SVGs in that same convention so first-run doesn't
           visually clash with the rest of the app. "?" in the third
           tip is left as literal text since it names the actual key to
           press, not a decorative stand-in. */
        '<div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:14px;">',
          '<div style="width:28px;height:28px;border-radius:6px;background:var(--color-accent-bg);border:1px solid var(--color-accent);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--color-accent);"><svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1v7M4 5l3 3 3-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 10v1.5A1.5 1.5 0 003.5 13h7A1.5 1.5 0 0012 11.5V10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>',
          '<div><div style="font-size:13px;color:var(--color-text);margin-bottom:2px;">Drop any file</div><div style="font-size:12px;color:var(--color-text-3);">Images, GIFs, and videos land right on the canvas</div></div>',
        '</div>',
        '<div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:14px;">',
          '<div style="width:28px;height:28px;border-radius:6px;background:var(--color-surface-2);border:1px solid var(--color-border);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--color-text-2);"><svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="2.75" stroke="currentColor" stroke-width="1.5"/><circle cx="7" cy="7" r="6" stroke="currentColor" stroke-width="1.2" opacity="0.4"/></svg></div>',
          secondTipRow,
        '</div>',
        '<div style="display:flex;gap:12px;align-items:flex-start;">',
          '<div style="width:28px;height:28px;border-radius:6px;background:var(--color-surface-2);border:1px solid var(--color-border);display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:14px;">?</div>',
          '<div><div style="font-size:13px;color:var(--color-text);margin-bottom:2px;">Press ? anytime</div><div style="font-size:12px;color:var(--color-text-3);">Opens the full keyboard shortcuts list</div></div>',
        '</div>',
      '</div>'
    ].join('');

    var startBtn = document.createElement('button');
    startBtn.textContent = 'Start using Kanvaz';
    startBtn.style.cssText = 'width:100%;padding:11px;background:var(--color-accent);border:none;border-radius:8px;color:#fff;font-family:var(--font-ui);font-size:14px;font-weight:600;cursor:pointer;transition:background 0.1s;';
    startBtn.onmouseenter = function() { startBtn.style.background = 'var(--color-accent-dim)'; };
    startBtn.onmouseleave = function() { startBtn.style.background = 'var(--color-accent)'; };
    startBtn.onclick = function() {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    box.appendChild(startBtn);

    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }

  /* ── Init ── */

  function init() {
    loadSettings();
    initMinimap();
    showFirstRunIfNeeded();
    registerSettingsSearchCommands();

    /* Plugins (4.2.0): re-scan whenever the window regains focus, so a
       plugin folder dropped in via "Add a Plugin…" is picked up as soon
       as the user tabs back — only does anything if the Plugins section
       is actually on screen right now. */
    window.addEventListener('focus', function() {
      if (currentPluginsListEl) {
        refreshPluginsList(currentPluginsListEl);
      }
    });

    /* A plugin (e.g. Theme Creator) can register a new theme after
       Settings has already been built once — rebuild the panel so its
       Theme dropdown picks up the addition, rather than requiring the
       user to close and reopen Settings themselves.

       Audit fix: registerTheme()'s own "__"-prefixed-id convention marks
       an id as an internal/ephemeral live-preview draft (see plugin-api.js's
       getAllThemes(), which already filters these out of anything user-
       facing) — but this listener didn't check e.detail.id before
       reacting, even though the CustomEvent carries it. A live color-
       picker preview (exactly the pattern that convention exists for —
       see the Theme Creator plugin) calls registerTheme('__draft__', ...)
       on every slider tick; each one fully closed and rebuilt Settings,
       destroying any open dropdown/native color picker and discarding
       whatever the user was mid-typing in an unrelated field. Only real,
       user-facing theme registrations should trigger a rebuild. */
    document.addEventListener('kanvaz-theme-registered', function(e) {
      var id = e && e.detail && e.detail.id;
      if (id && id.indexOf('__') === 0) return;
      /* Re-render in place only if the Settings section is still the
         one actually on screen (lastSettingsContainer stays attached to
         the DOM the whole time the side panel's Settings section is
         showing — see sidepanel.js). */
      if (lastSettingsContainer && lastSettingsContainer.isConnected) {
        renderSettingsInto(lastSettingsContainer);
      }
    });
  }

  return {
    init:           init,
    renderSettingsInto:   renderSettingsInto,
    renderPluginsScreen:  renderPluginsScreen,
    getDefaults:          function() { return JSON.parse(JSON.stringify(SETTINGS_DEFAULTS)); },
    closeSettingsSection: closeSettingsSection,
    showAbout:      showAbout,
    showShortcuts:  showShortcuts,
    loadSettings:   loadSettings,
    getSettings:    function() { return settings; },
    whenSettingsLoaded: whenSettingsLoaded,
    saveSettings:   saveSettings,
    schedulePersist: schedulePersist,
    /* Narrow, deliberate setter for plugins (e.g. Theme Creator) that
       need to change the active theme and have it persist + apply
       through the exact same path the Settings dropdown itself uses —
       not a generic "set any setting" hook, just this one field. */
    setTheme: function(themeId) {
      settings.theme = themeId;
      saveSettings();
    },
    /* Generic settings patch (4.5.0, MCP Bridge) — whitelisted against
       SETTINGS_DEFAULTS (never `_version`, that's internal migration
       bookkeeping, not a user-facing setting) so an unknown or
       plugin-management-adjacent key can't sneak in even if a caller
       tried. `theme` needs no special-casing despite setTheme()
       existing above it — that function is just `settings.theme = x;
       saveSettings()`, and applySettings() (called by saveSettings())
       already re-applies whatever settings.theme currently holds via
       KanvazPluginAPI._applyTheme() every time it runs, regardless of
       which code path set that field. One saveSettings() call at the
       end batches every changed field into a single persist + apply,
       not one per field. Returns which keys were actually applied vs.
       ignored, so a caller can tell a typo'd key from a real failure. */
    updateSettings: function(patch) {
      if (!patch || typeof patch !== 'object') return { ok: false, error: 'patch must be an object' };
      var applied = [];
      var ignored = [];
      for (var key in patch) {
        if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
        if (key === '_version' || !SETTINGS_DEFAULTS.hasOwnProperty(key)) { ignored.push(key); continue; }
        settings[key] = patch[key];
        applied.push(key);
      }
      if (applied.length) saveSettings();
      return { ok: true, applied: applied, ignored: ignored };
    }
  };

})();
