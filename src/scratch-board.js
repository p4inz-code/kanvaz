/* scratch-board.js — Scratch Board (9.5.0)
   Third view alongside Board/Map. Q&A decision: identical card behavior
   to Board view (same #canvas-world, same cards, same camera — this is
   NOT a separate layout algorithm like Map View), plus:
     - a configurable background (ruled lines / plain color / grid),
       independent of the app theme (#scratch-bg-canvas, replaces
       #canvas-grid only while active)
     - a board-wide annotation layer, independent of per-card annotation,
       with pen/highlighter/line/arrow/rectangle/ellipse tools
       (#scratch-strokes-canvas, a sibling of #canvas-world so it always
       renders above every card)
     - the existing Connections system is reused as-is for cross-card
       references; nothing here duplicates it.

   Deliberately does NOT reuse annotate.js's draw functions directly , 
   that module is tightly coupled to per-card DOM positioning and a
   locally-transformed (CSS-transform) canvas. Scratch's stroke canvas is
   a full-viewport SCREEN-space overlay (not CSS-transformed with
   #canvas-world), so every stroke point is stored in WORLD coordinates
   and mapped through KanvazCanvas.worldToScreen on every redraw instead —
   the same technique Map View's connection-line renderer already uses
   for its DOM-independent lines.

   Strokes are part of KanvazHistory's undo and redo (since 9.5.2, one step per stroke, and
   "Clean board" is one step too). Stroke width is fixed in screen pixels (does not scale
   with zoom), matching how the toolbar's line weight looks at any zoom. */

var KanvazScratchBoard = (function() {

  var bgCanvas = null, bgCtx = null;
  var strokeCanvas = null, strokeCtx = null;
  /* Issue 59: drawings marked Behind are painted on this second canvas, which sits under the cards. */
  var backCanvas = null, backCtx = null, skipBack = false;
  var toolbarEl = null;
  var eraserCursorEl = null;

  var active = false;

  var BG_STYLES = ['lines', 'color', 'grid'];
  var bgStyle = 'lines';
  var bgColor = '#1b1b22';
  /* Lines and grid get their OWN accent color, independent of each other
     and of bgColor (the plain fill), null means "not customized yet",
     auto-derived from bgColor's light/dark-ness (isDarkColor, below) so
     existing boards look exactly as before until someone actually picks
     a custom one. */
  var lineAccentColor = null;
  var gridAccentColor = null;

  /* Drawing tools. 'select' is a distinct pseudo-tool, not in this list —
     it's the Illustrator/Figma-style default state where the canvas
     behaves exactly like Board view (pan, click/drag cards, marquee-
     select) and NO stroke can be started. Found live: with a draw tool
     always armed and no way to turn it off, the user couldn't pan or
     select cards at all while Scratch was open, "select mode on, tools
     off; select mode off, tools on" was the explicit fix requested. */
  var HEADS = ['open', 'filled', 'dot', 'none'];
  var TOOLS = ['pen', 'highlighter', 'line', 'arrow', 'rect', 'ellipse', 'triangle', 'diamond', 'star', 'eraser'];
  /* Direct request: the eraser needs to be visibly sized, not a fixed
     invisible hit radius — tied to currentWidth (the same slider pen/
     shapes already use) so the on-screen circle cursor (below) actually
     reflects what a drag will erase. 10px floor keeps it usable even at
     the minimum width setting. */
  function eraserRadius() { return 10 + currentWidth * 2; }
  var currentTool = 'select';
  var currentColor = '#7C5CFC';
  var MIN_WIDTH = 1, MAX_WIDTH = 200, DEFAULT_WIDTH = 3;
  var currentWidth = DEFAULT_WIDTH;
  var currentOpacity = 1;   /* 0.1..1, user-adjustable; highlighter still applies its own extra cap on top */

  /* Audit fix: setState() previously trusted a loaded board file's
     "scratchStrokes" array completely, no cap on stroke count or points
     per stroke, and no per-stroke shape validation. drawStrokes() does a
     full O(strokes * points) redraw on every pan/zoom/resize frame while
     Scratch view is active (see canvas.js's applyTransform() hook), so a
     crafted/corrupted board file with an enormous strokes array (or one
     stroke with millions of points) would make the UI visibly stutter or
     freeze the moment the user pans/zooms/resizes with Scratch open —
     not on file load itself, but on the very next interaction. These
     caps are generous for any real hand-drawn annotation (a few thousand
     points is already an extremely long freehand gesture) while keeping
     a worst-case redraw bounded. */
  var MAX_STROKES = 4000;
  var MAX_POINTS_PER_STROKE = 4000;

  function sanitizeStrokes(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length && out.length < MAX_STROKES; i++) {
      var s = raw[i];
      if (!s || typeof s !== 'object' || !Array.isArray(s.points)) continue;
      var tool = TOOLS.indexOf(s.tool) !== -1 ? s.tool : 'pen';
      var color = typeof s.color === 'string' ? s.color : '#7C5CFC';
      var width = (typeof s.width === 'number' && isFinite(s.width)) ? Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, s.width)) : DEFAULT_WIDTH;
      var opacity = (typeof s.opacity === 'number' && isFinite(s.opacity)) ? Math.max(0.1, Math.min(1, s.opacity)) : 1;
      var points = [];
      for (var j = 0; j < s.points.length && points.length < MAX_POINTS_PER_STROKE; j++) {
        var p = s.points[j];
        if (p && typeof p.x === 'number' && typeof p.y === 'number' && isFinite(p.x) && isFinite(p.y)) {
          var pk = { x: p.x, y: p.y };
          if (typeof p.k === 'number' && isFinite(p.k)) pk.k = Math.round(Math.max(0.2, Math.min(2.5, p.k)) * 100) / 100;
          points.push(pk);
        }
      }
      if (points.length >= 1) {
        var st = { tool: tool, color: color, width: width, opacity: opacity, points: points };
        if (typeof s.angle === 'number' && isFinite(s.angle) && s.angle) st.angle = ((s.angle % 360) + 360) % 360;
        if (s.fill === true) st.fill = true;
        if (s.back === true) st.back = true;
        if (HEADS.indexOf(s.head) !== -1 && s.head !== 'open') st.head = s.head;
        if (tool === 'arrow' && HEADS.indexOf(s.tail) !== -1 && s.tail !== 'none') st.tail = s.tail;
        if (tool === 'arrow' && typeof s.outlineW === 'number' && isFinite(s.outlineW) && s.outlineW > 0) {
          st.outlineW = Math.min(60, Math.round(s.outlineW * 10) / 10);
          if (typeof s.outlineColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.outlineColor)) st.outlineColor = s.outlineColor;
        }
        if (tool === 'arrow' && typeof s.bend === 'number' && isFinite(s.bend) && s.bend) st.bend = Math.max(-2, Math.min(2, Math.round(s.bend * 100) / 100));
        if (typeof s.headSize === 'number' && isFinite(s.headSize) && s.headSize !== 12) st.headSize = Math.max(6, Math.min(300, s.headSize));
        if (typeof s.fillColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.fillColor)) st.fillColor = s.fillColor;
        if (typeof s.fillAlpha === 'number' && isFinite(s.fillAlpha) && s.fillAlpha !== 28) st.fillAlpha = Math.max(5, Math.min(100, Math.round(s.fillAlpha)));
        out.push(st);
      }
    }
    return out;
  }

  /* Committed strokes: { tool, color, points: [{x,y}] } — points are
     world-space. pen/highlighter accumulate many points; line/arrow/
     rect/ellipse store exactly two (start, end). */
  var strokes = [];

  var isDrawing = false;
  var drawStart = null;   /* world {x,y} — shape tools */
  var livePoints = null;  /* world points — pen/highlighter, in progress */

  var redrawRafId = null;

  /* ── Init ── */

  function init() {
    bgCanvas = document.getElementById('scratch-bg-canvas');
    strokeCanvas = document.getElementById('scratch-strokes-canvas');
    toolbarEl = document.getElementById('scratch-toolbar');
    eraserCursorEl = document.getElementById('scratch-eraser-cursor');
    if (!bgCanvas || !strokeCanvas) return;

    bgCtx = bgCanvas.getContext('2d');
    strokeCtx = strokeCanvas.getContext('2d');
    backCanvas = document.getElementById('scratch-back-canvas');
    if (backCanvas) backCtx = backCanvas.getContext('2d');

    buildStyleBar();
    bindToolbar();
    bindDrawing();
    bindSelect();

    var container = document.getElementById('canvas-container');
    if (container && typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(function() {
        resizeCanvases();
        requestRedraw();
      }).observe(container);
    } else {
      window.addEventListener('resize', function() {
        resizeCanvases();
        requestRedraw();
      });
    }

    resizeCanvases();
    /* Board View is the default view, so the drawing layer starts on the board. */
    setActive(true);
  }

  function resizeCanvases() {
    var container = document.getElementById('canvas-container');
    if (!container) return;
    var w = container.clientWidth;
    var h = container.clientHeight;
    if (bgCanvas.width !== w || bgCanvas.height !== h) {
      bgCanvas.width = w;
      bgCanvas.height = h;
    }
    if (strokeCanvas.width !== w || strokeCanvas.height !== h) {
      strokeCanvas.width = w;
      strokeCanvas.height = h;
    }
    if (backCanvas && (backCanvas.width !== w || backCanvas.height !== h)) {
      backCanvas.width = w;
      backCanvas.height = h;
    }
  }

  /* Called from canvas.js's applyTransform() rAF-throttled redraw hook
     (see the small addition there) so the background and strokes track
     pan/zoom in lockstep with the cards, without Scratch Board owning
     its own separate pan/zoom loop. */
  function redraw() {
    if (!active) return;
    resizeCanvases();
    drawStrokes();
  }

  function requestRedraw() {
    if (!active) return;
    if (redrawRafId) return;
    redrawRafId = requestAnimationFrame(function() {
      redrawRafId = null;
      redraw();
    });
  }

  /* Reads the same Grid lines setting the board grid uses. Defaults to on
     when settings are not available yet, which matches the app default. */
  function gridLinesEnabled() {
    if (typeof KanvazUI_Extended === 'undefined' || !KanvazUI_Extended.getSettings) return true;
    var current = KanvazUI_Extended.getSettings();
    return !current || current.dotGridVisible !== false;
  }

  /* ── Show / hide ── */

  /* "Active" now means the drawing layer is on the board: true in Board View, false in Map View.
     Drawing is a tool inside Board View (the island), so this no longer hides the grid, shows a
     separate background or opens a separate toolbar. The pen and friends only catch the pointer
     while one of them is armed (see setTool). */
  function setActive(on) {
    if (active === on) return;
    active = on;

    if (active) {
      strokeCanvas.style.display = 'block';
      if (backCanvas) backCanvas.style.display = 'block';
      resizeCanvases();
      setTool(currentTool);   /* restores whether the layer catches the pointer */
      redraw();
    } else {
      strokeCanvas.style.display = 'none';
      if (backCanvas) backCanvas.style.display = 'none';
      strokeCanvas.style.pointerEvents = 'none';
      if (eraserCursorEl) eraserCursorEl.hidden = true;
      selected = [];
    }
    syncStyleBar();
    syncProperties();
  }

  function isActive() { return active; }

  /* False whenever the Select tool is active, even though Scratch itself
     is, that's the whole point of Select: Illustrator/Figma-style "hands
     off drawing, canvas behaves like Board view" mode. canvas.js checks
     THIS (not isActive()) to decide whether to block its own pan/
     marquee-select gestures. */
  function isToolArmed() { return active && currentTool !== 'select'; }

  /* Bug avoided here: going inactive always falls back to Board (Map's
     own toggle()/updateToggleBtn() runs its own correction right after
     this, in app.js's btn-view-map handler, when the switch is actually
     Scratch -> Map), so restoring btnBoard's active class unconditionally
     on deactivate is correct for both real target views, not just Board. */
  /* The Board and Map buttons are kept in step by Map View itself. Nothing to do here since
     Scratch stopped being a view. Kept so older callers do not break. */
  function updateToggleBtn() {}

  /* ── Background rendering ──
     Deliberately a single-tier grid/ruled-line renderer, simpler than
     canvas-grid's two-tier minor/major system, this is a plain
     annotate-everything surface, not a precision alignment aid, so the
     extra fidelity isn't worth the complexity here. World-spaced and
     offset by the live viewport (tx/ty/scale) so it pans/zooms exactly
     like canvas-grid does. */

  function isDarkColor(hex) {
    var r = parseInt(hex.substr(1, 2), 16) || 0;
    var g = parseInt(hex.substr(3, 2), 16) || 0;
    var b = parseInt(hex.substr(5, 2), 16) || 0;
    var luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luma < 0.5;
  }

  function drawBackground() {
    if (!bgCtx) return;
    var w = bgCanvas.width, h = bgCanvas.height;
    bgCtx.clearRect(0, 0, w, h);
    bgCtx.fillStyle = bgColor;
    bgCtx.fillRect(0, 0, w, h);

    /* The plain background still fills, but no ruled lines or grid are
       drawn while Grid lines is off. */
    if (!gridLinesEnabled()) return;
    if (bgStyle === 'color') return;

    var vp = (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.getViewport)
      ? KanvazCanvas.getViewport() : { tx: 0, ty: 0, scale: 1 };
    var tx = vp.tx, ty = vp.ty, scale = vp.scale || 1;

    var autoColor = isDarkColor(bgColor) ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
    bgCtx.strokeStyle = (bgStyle === 'lines' ? lineAccentColor : gridAccentColor) || autoColor;
    bgCtx.lineWidth = 1;

    if (bgStyle === 'lines') {
      var spacing = 28 * scale;
      if (spacing < 6) return; /* too dense to be useful, skip like drawGrid does at extreme zoom */
      var startY = ty % spacing;
      bgCtx.beginPath();
      for (var y = startY; y < h; y += spacing) {
        bgCtx.moveTo(0, Math.round(y) + 0.5);
        bgCtx.lineTo(w, Math.round(y) + 0.5);
      }
      bgCtx.stroke();
    } else if (bgStyle === 'grid') {
      var cell = 24 * scale;
      if (cell < 4) return;
      var offX = tx % cell;
      var offY = ty % cell;
      bgCtx.beginPath();
      for (var gx = offX; gx < w; gx += cell) {
        bgCtx.moveTo(Math.round(gx) + 0.5, 0);
        bgCtx.lineTo(Math.round(gx) + 0.5, h);
      }
      for (var gy = offY; gy < h; gy += cell) {
        bgCtx.moveTo(0, Math.round(gy) + 0.5);
        bgCtx.lineTo(w, Math.round(gy) + 0.5);
      }
      bgCtx.stroke();
    }
  }

  function cycleBgStyle() {
    var idx = BG_STYLES.indexOf(bgStyle);
    bgStyle = BG_STYLES[(idx + 1) % BG_STYLES.length];
    updateBgStyleBtn();
    requestRedraw();
    markDirty();
  }

  /* Icon shown for each style — used as a NEXT-STATE preview below, not
     the current state (see updateBgStyleBtn's comment). */
  var BG_STYLE_ICONS = {
    lines: '<line x1="3" y1="8" x2="21" y2="8"/><line x1="3" y1="13" x2="21" y2="13"/><line x1="3" y1="18" x2="21" y2="18"/>',
    grid:  '<line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>',
    color: '<rect x="4" y="4" width="16" height="16" rx="2"/>'
  };

  function updateBgStyleBtn() {
    var btn = document.getElementById('scratch-tool-bgstyle');
    if (btn) {
      var titles = { lines: 'Background: ruled lines (click to cycle)', color: 'Background: plain color (click to cycle)', grid: 'Background: grid (click to cycle)' };
      btn.title = titles[bgStyle] || 'Background style';
      /* Bug fix: the icon never changed, only the title — always showed
         the same 3-line glyph no matter which style was active. Direct
         feedback: "when it's lines it'll show grid as next, and if grid
         then lines", i.e. show what clicking will switch TO (a "next
         state" preview), the convention most cycle-toggle buttons in
         other creative tools already use, rather than a static icon or
         a same-as-current one that gives no clue what a click will do. */
      var nextStyle = BG_STYLES[(BG_STYLES.indexOf(bgStyle) + 1) % BG_STYLES.length];
      var svg = btn.querySelector('svg');
      if (svg) svg.innerHTML = BG_STYLE_ICONS[nextStyle] || BG_STYLE_ICONS.lines;
    }
    /* The accent swatch only means something for 'lines'/'grid' (the
       plain 'color' style has no line strokes to tint), hidden for
       'color', and re-targeted to whichever of lineAccentColor/
       gridAccentColor is relevant whenever the style changes. */
    var accentSwatch = document.getElementById('scratch-accent-color-swatch');
    if (accentSwatch) {
      if (bgStyle === 'color') {
        accentSwatch.style.display = 'none';
      } else {
        accentSwatch.style.display = '';
        accentSwatch.title = (bgStyle === 'lines' ? 'Line' : 'Grid') + ' color';
        var current = (bgStyle === 'lines' ? lineAccentColor : gridAccentColor) || (isDarkColor(bgColor) ? '#ffffff' : '#000000');
        accentSwatch.value = current;
      }
    }
  }

  /* ── Stroke rendering ── */

  /* Takes a stroke-shaped object ({tool, width, opacity, ...}) rather than
     just a tool name, since width/opacity are now per-stroke (captured at
     draw time from the toolbar's live settings, see currentWidth/
     currentOpacity) instead of one fixed value for the whole tool. The
     highlighter still enforces its own minimum width and an opacity
     ceiling on top of whatever the user picked, a 2px "highlighter"
     wouldn't read as one, and a fully opaque one hides everything under
     it, defeating the point of a highlighter. */
  function strokeStyleFor(s) {
    var width = (typeof s.width === 'number') ? s.width : DEFAULT_WIDTH;
    var opacity = (typeof s.opacity === 'number') ? s.opacity : 1;
    if (s.tool === 'highlighter') return { width: Math.max(width, 10), alpha: Math.min(opacity, 0.35), cap: 'round' };
    return { width: width, alpha: opacity, cap: 'round' };
  }

  /* worldToScreen() (canvas.js) returns PAGE-absolute coordinates
     (it adds container.getBoundingClientRect().left/top so cursor math
     works anywhere on the page). strokeCanvas is an absolute, inset:0
     child of #canvas-container, so its own bounding rect is identical to
     the container's, meaning worldToScreen's page-absolute output and
     this canvas's local (0,0)-origin coordinate space differ by exactly
     that same rect.left/top, which is also exactly what worldToScreen
     added. Recomputing from the raw viewport (tx/ty/scale) instead of
     calling worldToScreen + subtracting the rect back out avoids two
     redundant getBoundingClientRect() calls per point on every redraw. */
  function worldToLocal(pt) {
    var vp = (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.getViewport)
      ? KanvazCanvas.getViewport() : { tx: 0, ty: 0, scale: 1 };
    return { x: pt.x * vp.scale + vp.tx, y: pt.y * vp.scale + vp.ty };
  }

  /* projectFn: optional, defaults to worldToLocal (the live canvas's own
     pan/zoom). exportRenderStrokes() (below) passes a DIFFERENT projection
    , the export canvas's own bounding-box/scale, not the live viewport , 
     so the same drawing logic renders correctly into either target. */
  /* Issue 65: a pen point can carry k, the width factor from the pressure at that moment, so a stroke gets thicker and
     thinner as the pen presses harder and lighter. Strokes without k (mouse, touch, older boards) draw as before. */
  function hasPressure(pts) {
    for (var i = 0; i < pts.length; i++) if (typeof pts[i].k === 'number') return true;
    return false;
  }
  function drawPressureStroke(ctx, pts, project, base) {
    var n = pts.length, P = [], i;
    for (i = 0; i < n; i++) { var q = project(pts[i]); P.push({ x: q.x, y: q.y, k: typeof pts[i].k === 'number' ? pts[i].k : 1 }); }
    function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    /* Segments of nearly the same width go into one path. One canvas stroke per point made panning a board full of pen work
       stutter; widths are rounded to half a pixel, which the eye cannot tell apart. */
    var open = false, width = 0;
    function piece(w, from, ctl, to) {
      w = Math.max(0.5, Math.round(w * 2) / 2);
      if (!open || w !== width) {
        if (open) ctx.stroke();
        width = w; open = true;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
      }
      if (ctl) ctx.quadraticCurveTo(ctl.x, ctl.y, to.x, to.y); else ctx.lineTo(to.x, to.y);
    }
    piece(base * P[0].k, P[0], null, mid(P[0], P[1]));
    for (i = 1; i < n - 1; i++) piece(base * P[i].k, mid(P[i - 1], P[i]), P[i], mid(P[i], P[i + 1]));
    piece(base * P[n - 1].k, mid(P[n - 2], P[n - 1]), null, P[n - 1]);
    if (open) ctx.stroke();
  }

  /* How many canvas pixels one board unit is, for the live view or for an export. Line widths and arrow heads are in board
     units (issue 67), so they shrink and grow with the pictures instead of staying the same size on screen. */
  function scaleOf(project) {
    var a = project({ x: 0, y: 0 }), b = project({ x: 1, y: 0 });
    return Math.abs(b.x - a.x) || 1;
  }
  function viewScale() {
    var vp = (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.getViewport) ? KanvazCanvas.getViewport() : null;
    return (vp && vp.scale) || 1;
  }
  var MIN_LINE_PX = 0.75;   /* a line never gets so thin that it disappears */

  function drawOneStroke(ctx, s, projectFn) {
    if (!s.points || s.points.length < 1) return;
    var project = projectFn || worldToLocal;
    var style = strokeStyleFor(s);
    var z = scaleOf(project);
    style.width = Math.max(MIN_LINE_PX, style.width * z);
    ctx.save();
    ctx.globalAlpha = style.alpha;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = style.width;
    ctx.lineCap = style.cap;
    ctx.lineJoin = 'round';
    if (s.angle) {
      var rc = project(strokeCenterWorld(s));
      ctx.translate(rc.x, rc.y); ctx.rotate(s.angle * Math.PI / 180); ctx.translate(-rc.x, -rc.y);
    }

    if (s.tool === 'pen' || s.tool === 'highlighter') {
      var pts = s.points;
      if (s.tool === 'pen' && pts.length >= 3 && hasPressure(pts) && style.alpha >= 0.99) {
        drawPressureStroke(ctx, pts, project, style.width);
      } else if (pts.length < 3) {
        ctx.beginPath();
        var only0 = project(pts[0]);
        ctx.moveTo(only0.x, only0.y);
        for (var oi = 1; oi < pts.length; oi++) { var op = project(pts[oi]); ctx.lineTo(op.x, op.y); }
        ctx.stroke();
      } else {
        /* Quadratic-through-midpoints smoothing — a standard, cheap
           freehand-ink technique (each raw point becomes a curve control
           point, the curve itself passes through the MIDPOINT of each
           consecutive pair) that removes the faceted look of a plain
           polyline without any real cost or dependency. Only applied to
           the final committed render, not the live in-progress segment
           drawLiveSegment() paints per pointermove — smoothing needs the
           next point to already exist, which a live last segment doesn't
           have yet, and redoing it every frame would cost more than it's
           worth for a preview that's about to be replaced anyway. */
        ctx.beginPath();
        var p0 = project(pts[0]);
        var p1 = project(pts[1]);
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
        for (var i = 1; i < pts.length - 1; i++) {
          var cur = project(pts[i]);
          var next = project(pts[i + 1]);
          var midX = (cur.x + next.x) / 2, midY = (cur.y + next.y) / 2;
          ctx.quadraticCurveTo(cur.x, cur.y, midX, midY);
        }
        var last = project(pts[pts.length - 1]);
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
    } else if (s.points.length >= 2) {
      var a = project(s.points[0]);
      var b = project(s.points[1]);
      if (s.tool === 'line') {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else if (s.tool === 'arrow') {
        drawArrow(ctx, a.x, a.y, b.x, b.y, s, z);
      } else if (CLOSED.indexOf(s.tool) !== -1) {
        ctx.beginPath();
        closedPath(ctx, s.tool, a, b);
        if (s.fill) {
          var ga = ctx.globalAlpha;
          ctx.globalAlpha = ga * ((s.fillAlpha || 28) / 100);
          ctx.fillStyle = s.fillColor || s.color;
          ctx.fill();
          ctx.globalAlpha = ga;
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* Arrow heads (issue 45): open (two strokes), filled triangle, dot, or none. The head size is in pixels and
     scales a little with the line thickness so a thick arrow never has a tiny head. */
  /* Curved arrows (issue 45): s.bend pushes the middle of the arrow sideways by bend times the half-length, which
     bends it into a quadratic curve. 0 is straight. The control point is mid + bend * (-dy, dx). */
  function bendControl(x1, y1, x2, y2, bend) {
    return { x: (x1 + x2) / 2 - bend * (y2 - y1), y: (y1 + y2) / 2 + bend * (x2 - x1) };
  }
  function curvePoints(a, b, bend, n) {
    var q = bendControl(a.x, a.y, b.x, b.y, bend), out = [];
    for (var i = 0; i <= n; i++) {
      var tt = i / n, u = 1 - tt;
      out.push({ x: u * u * a.x + 2 * u * tt * q.x + tt * tt * b.x, y: u * u * a.y + 2 * u * tt * q.y + tt * tt * b.y });
    }
    return out;
  }

  /* One arrow head at (tx, ty), pointing along `angle`. Used for the end of an arrow and, since 9.9.13, for its start. */
  function drawHead(ctx, tx, ty, angle, size, head, grow) {
    if (head === 'open') {
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - size * Math.cos(angle - Math.PI / 6), ty - size * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - size * Math.cos(angle + Math.PI / 6), ty - size * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    } else if (head === 'filled') {
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - size * Math.cos(angle - Math.PI / 7), ty - size * Math.sin(angle - Math.PI / 7));
      ctx.lineTo(tx - size * Math.cos(angle + Math.PI / 7), ty - size * Math.sin(angle + Math.PI / 7));
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
      if (grow) { ctx.lineWidth = grow * 2; ctx.lineJoin = 'round'; ctx.stroke(); }
    } else if (head === 'dot') {
      ctx.beginPath();
      ctx.arc(tx - size * 0.35 * Math.cos(angle), ty - size * 0.35 * Math.sin(angle), size * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
      if (grow) { ctx.lineWidth = grow * 2; ctx.stroke(); }
    }
  }
  /* How far the line stops short of the tip so a filled head or dot is not drawn over the line. */
  function headInset(head, size) { return head === 'filled' ? size * 0.8 : (head === 'dot' ? size * 0.35 : 0); }

  function drawArrow(ctx, x1, y1, x2, y2, s, z) {
    var head = (s && s.head) || 'open';
    var tail = (s && s.tail) || 'none';
    var size = ((s && s.headSize) || 12) * (z || 1);
    var bend = (s && s.bend) || 0;
    var q = bend ? bendControl(x1, y1, x2, y2, bend) : null;
    /* The end head points along the end of the curve: from the control point to the tip. The start head points the other way. */
    var angle = q ? Math.atan2(y2 - q.y, x2 - q.x) : Math.atan2(y2 - y1, x2 - x1);
    var angle0 = q ? Math.atan2(y1 - q.y, x1 - q.x) : Math.atan2(y1 - y2, x1 - x2);
    var ie = head === 'none' ? 0 : headInset(head, size), is = tail === 'none' ? 0 : headInset(tail, size);
    var ex = x2 - ie * Math.cos(angle), ey = y2 - ie * Math.sin(angle);
    var sx = x1 - is * Math.cos(angle0), sy = y1 - is * Math.sin(angle0);
    var mainColor = ctx.strokeStyle, baseW = ctx.lineWidth;
    function pass(color, grow) {
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = baseW + grow * 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      if (q) ctx.quadraticCurveTo(q.x, q.y, ex, ey); else ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.lineWidth = baseW + grow * 2;
      if (head !== 'none') drawHead(ctx, x2, y2, angle, size, head, grow);
      if (tail !== 'none') drawHead(ctx, x1, y1, angle0, size, tail, grow);
    }
    /* Issue 73: an outline is the same arrow drawn first in the outline colour, wider on every side. */
    var ow = (s && s.outlineW) ? s.outlineW * (z || 1) : 0;
    if (ow > 0) pass((s && s.outlineColor) || '#000000', ow);
    pass(mainColor, 0);
  }

  function drawEllipse(ctx, x1, y1, x2, y2) {
    var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    var rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  /* ── Eraser ── Whole-stroke eraser (drag over a stroke to remove it
     entirely), the standard behavior in whiteboard apps — not pixel-level
     partial erasing, which would need a raster (not vector) stroke model.
     Hit-tests against each stroke's actual rendered geometry in LOCAL
     canvas space (matching where the cursor really is), not just a
     straight line between its two corner points, a rect/ellipse's real
     edges, not the diagonal across its bounding box. */

  function distToSegment(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var lenSq = dx * dx + dy * dy;
    var t = lenSq > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    var px = a.x + t * dx, py = a.y + t * dy;
    return Math.sqrt((p.x - px) * (p.x - px) + (p.y - py) * (p.y - py));
  }

  function strokeSegmentsLocalRaw(s) {
    var pts = s.points;
    if (!pts || pts.length < 1) return [];
    if (s.tool === 'pen' || s.tool === 'highlighter') {
      var segs = [];
      var prev = worldToLocal(pts[0]);
      for (var i = 1; i < pts.length; i++) {
        var cur = worldToLocal(pts[i]);
        segs.push([prev, cur]);
        prev = cur;
      }
      return segs;
    }
    if (pts.length < 2) return [];
    var a = worldToLocal(pts[0]), b = worldToLocal(pts[1]);
    if (s.tool === 'arrow' && s.bend) {
      var cp = curvePoints(a, b, s.bend, 16), cs = [];
      for (var ci = 0; ci < cp.length - 1; ci++) cs.push([cp[ci], cp[ci + 1]]);
      return cs;
    }
    if (s.tool === 'line' || s.tool === 'arrow') return [[a, b]];
    if (s.tool === 'rect') {
      var x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
      var y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
      return [
        [{ x: x1, y: y1 }, { x: x2, y: y1 }],
        [{ x: x2, y: y1 }, { x: x2, y: y2 }],
        [{ x: x2, y: y2 }, { x: x1, y: y2 }],
        [{ x: x1, y: y2 }, { x: x1, y: y1 }]
      ];
    }
    if (s.tool === 'ellipse') {
      var cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      var rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
      var esegs = [], N = 24, prevP = null;
      for (var k = 0; k <= N; k++) {
        var t = (k / N) * Math.PI * 2;
        var p = { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) };
        if (prevP) esegs.push([prevP, p]);
        prevP = p;
      }
      return esegs;
    }
    if (s.tool === 'triangle' || s.tool === 'diamond' || s.tool === 'star') {
      var o = [];
      var bx = Math.min(a.x, b.x), by = Math.min(a.y, b.y), bw = Math.abs(b.x - a.x), bh = Math.abs(b.y - a.y), mx = bx + bw / 2, my = by + bh / 2, poly;
      if (s.tool === 'triangle') poly = [{ x: mx, y: by }, { x: bx + bw, y: by + bh }, { x: bx, y: by + bh }];
      else if (s.tool === 'diamond') poly = [{ x: mx, y: by }, { x: bx + bw, y: my }, { x: mx, y: by + bh }, { x: bx, y: my }];
      else {
        poly = [];
        for (var si = 0; si < 10; si++) {
          var rr = si % 2 ? 0.45 : 1, an = -Math.PI / 2 + si * Math.PI / 5;
          poly.push({ x: mx + Math.cos(an) * (bw / 2) * rr, y: my + Math.sin(an) * (bh / 2) * rr });
        }
      }
      for (var pi = 0; pi < poly.length; pi++) o.push([poly[pi], poly[(pi + 1) % poly.length]]);
      return o;
    }
    return [];
  }

  /* Segments in canvas pixels, turned by the stroke's angle about the centre of its box. */
  function strokeSegmentsLocal(s) {
    var segs = strokeSegmentsLocalRaw(s);
    if (!s.angle || !segs.length) return segs;
    var c = worldToLocal(strokeCenterWorld(s)), out = [];
    for (var i = 0; i < segs.length; i++) {
      var p = rotPt(segs[i][0].x, segs[i][0].y, c.x, c.y, s.angle), q = rotPt(segs[i][1].x, segs[i][1].y, c.x, c.y, s.angle);
      out.push([p, q]);
    }
    return out;
  }

  function eraseAt(localX, localY) {
    var changed = false;
    var p = { x: localX, y: localY };
    for (var i = strokes.length - 1; i >= 0; i--) {
      var style = strokeStyleFor(strokes[i]);
      var radius = eraserRadius() + style.width * viewScale() / 2;
      var segs = strokeSegmentsLocal(strokes[i]);
      for (var j = 0; j < segs.length; j++) {
        if (distToSegment(p, segs[j][0], segs[j][1]) <= radius) {
          strokes.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    return changed;
  }

  /* The part of the board the canvas shows, in board units. */
  function visibleWorld() {
    var vp = (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.getViewport) ? KanvazCanvas.getViewport() : null;
    if (!vp || !vp.scale) return null;
    return { x1: -vp.tx / vp.scale, y1: -vp.ty / vp.scale, x2: (strokeCanvas.width - vp.tx) / vp.scale, y2: (strokeCanvas.height - vp.ty) / vp.scale };
  }
  function inView(s, v) {
    if (!v || !s.points || !s.points.length) return true;
    var b = strokeBBox(s), pad = strokeStyleFor(s).width * 2 + ((s.headSize || 12) * 2) + 4;
    if (s.bend) pad += Math.max(b.w, b.h) * Math.abs(s.bend);
    if (s.angle) pad += Math.max(b.w, b.h);
    if (s.outlineW) pad += s.outlineW * 2;
    return b.maxx + pad >= v.x1 && b.minx - pad <= v.x2 && b.maxy + pad >= v.y1 && b.miny - pad <= v.y2;
  }

  function drawCommittedOnly() {
    if (!strokeCtx) return;
    strokeCtx.clearRect(0, 0, strokeCanvas.width, strokeCanvas.height);
    if (backCtx) backCtx.clearRect(0, 0, backCanvas.width, backCanvas.height);
    var vis = visibleWorld();
    for (var i = 0; i < strokes.length; i++) {
      if (!inView(strokes[i], vis)) continue;   /* off screen strokes cost nothing while panning and zooming */
      drawOneStroke((strokes[i].back && backCtx) ? backCtx : strokeCtx, strokes[i]);
    }
    drawSelectionOverlay();
  }

  function liveStrokeShape() {
    var o = { tool: currentTool, color: currentColor, width: currentWidth, opacity: currentOpacity };
    if (currentBack) o.back = true;
    if (currentFill && CLOSED.indexOf(currentTool) !== -1) {
      o.fill = true;
      if (currentFillColor) o.fillColor = currentFillColor;
      if (currentFillAlpha !== 28) o.fillAlpha = currentFillAlpha;
    }
    if (currentTool === 'arrow') {
      if (currentHead !== 'open') o.head = currentHead;
      if (currentTail !== 'none') o.tail = currentTail;
      if (currentHeadSize !== 12) o.headSize = currentHeadSize;
      if (currentOutlineW > 0) { o.outlineW = currentOutlineW; o.outlineColor = currentOutline; }
    }
    return o;
  }

  function drawStrokes() {
    drawCommittedOnly();
    if (isDrawing) {
      if ((currentTool === 'pen' || currentTool === 'highlighter') && livePoints && livePoints.length) {
        var ls = liveStrokeShape(); ls.points = livePoints;
        drawOneStroke(strokeCtx, ls);
      } else if (drawStart && liveEnd) {
        var ss = liveStrokeShape(); ss.points = [drawStart, liveEnd];
        drawOneStroke(strokeCtx, ss);
      }
    }
  }

  var liveEnd = null;

  /* Perf (found live — a full committed-strokes redraw on every single
     pointermove got visibly laggy once a board had more than a handful
     of strokes on it, same class of frame-cost annotate.js already
     avoids for its own per-card canvas). Same fix as annotate.js's own
     onMove(): draw only what changed for this frame instead of repainting
     the whole layer.
       - pen/highlighter: append ONE short two-point segment per move
         event directly onto the live canvas (no clear) — never re-strokes
         the already-drawn part of the gesture, so this is O(1) per move
         instead of O(points so far), and (for the translucent
         highlighter) avoids the same compounding-opacity bug annotate.js
         documents for the identical reason.
       - line/arrow/rect/ellipse: these have to erase-and-redraw their
         live preview every frame (the shape's extent changes, not just
         grows), so those still need a full-layer restore — but from a
         cached ImageData snapshot taken ONCE at pointerdown, not a
         strokes-array replay every frame. */
  var committedSnapshot = null;
  var lastLivePoint = null;

  /* The width factor for this pen event, or null for a mouse, touch or a pen that sends no pressure. */
  function pressureK(e) {
    if (!e || e.pointerType !== 'pen' || !(e.pressure > 0) || typeof KanvazPenTouch === 'undefined') return null;
    var k = KanvazPenTouch.pressureFactor(e.pressure);
    return (typeof k === 'number' && isFinite(k)) ? k : null;
  }

  function drawLiveSegment(p0, p1) {
    var style = strokeStyleFor(liveStrokeShape());
    var a = worldToLocal(p0), b = worldToLocal(p1);
    strokeCtx.save();
    strokeCtx.globalAlpha = style.alpha;
    strokeCtx.strokeStyle = currentColor;
    strokeCtx.lineWidth = Math.max(MIN_LINE_PX, style.width * viewScale()) * ((currentTool === 'pen' && typeof p1.k === 'number') ? p1.k : 1);
    strokeCtx.lineCap = style.cap;
    strokeCtx.lineJoin = 'round';
    strokeCtx.beginPath();
    strokeCtx.moveTo(a.x, a.y);
    strokeCtx.lineTo(b.x, b.y);
    strokeCtx.stroke();
    strokeCtx.restore();
  }

  /* ── Pointer handling ──
     strokeCanvas.style.pointerEvents only becomes 'auto' while a tool is
     armed (see bindToolbar/setTool below) — cards underneath stay fully
     clickable/draggable the rest of the time, per the Q&A's requirement
     that Scratch's card behavior stays identical to Board view. Panning/
     marquee-select on the canvas underneath is blocked for the same
     duration by a matching guard added in canvas.js's own mousedown
     handler (see KanvazScratchBoard.isToolArmed()) — found live: without
     it, a drag meant to draw a stroke also started a pan underneath it
     at the same time. */

  function localPoint(e) {
    var rect = strokeCanvas.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  }

  function toWorld(sx, sy) {
    var container = document.getElementById('canvas-container');
    var rect = container.getBoundingClientRect();
    return KanvazCanvas.screenToWorld(sx + rect.left, sy + rect.top);
  }

  /* Illustrator-style Shift constrain: line/arrow snap to 0/45/90°
     increments, rect/ellipse constrain to equal width/height (a perfect
     square/circle). Computed in WORLD space, which is safe here — the
     board's pan/zoom is a uniform scale + translate (no shear/rotation),
     so an angle or an equal-aspect relationship in world space is the
     same relationship on screen. */
  function constrainShapePoint(start, raw, tool, shiftKey) {
    if (!shiftKey) return raw;
    var dx = raw.x - start.x, dy = raw.y - start.y;
    if (tool === 'line' || tool === 'arrow') {
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.0001) return raw;
      var angle = Math.atan2(dy, dx);
      var snap = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      return { x: start.x + Math.cos(snap) * dist, y: start.y + Math.sin(snap) * dist };
    }
    if (tool === 'rect' || tool === 'ellipse') {
      var m = Math.max(Math.abs(dx), Math.abs(dy));
      return { x: start.x + (dx < 0 ? -m : m), y: start.y + (dy < 0 ? -m : m) };
    }
    return raw;
  }

  /* ── Select, move, rotate and resize strokes (9.9.0) ──
     In the Select tool the stroke canvas lets every click through to the cards. A capture listener on the
     canvas container checks whether the click lands on a stroke, or on the handles of the selected one, and only
     then takes the click. Strokes keep an optional angle (degrees, about the centre of their box) and fill. */

  var selected = [];     /* indices into strokes */
  var gesture = null;
  var justDrawnShape = false;
  var HANDLE = 9;        /* hit radius of a handle, in screen pixels */
  var CLOSED = ['rect', 'ellipse', 'triangle', 'diamond', 'star'];

  function accentColor() {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--color-accent');
    return (v && v.trim()) || '#9D7FFF';
  }
  function surfaceColor() {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--color-surface');
    return (v && v.trim()) || 'rgb(26, 26, 34)';
  }

  function strokeBBox(s) {
    var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (var i = 0; i < s.points.length; i++) {
      var p = s.points[i];
      if (p.x < minx) minx = p.x; if (p.x > maxx) maxx = p.x;
      if (p.y < miny) miny = p.y; if (p.y > maxy) maxy = p.y;
    }
    return { minx: minx, miny: miny, maxx: maxx, maxy: maxy, w: maxx - minx, h: maxy - miny };
  }
  function strokeCenterWorld(s) {
    var b = strokeBBox(s);
    return { x: (b.minx + b.maxx) / 2, y: (b.miny + b.maxy) / 2 };
  }
  function rotPt(x, y, cx, cy, deg) {
    var r = deg * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
    return { x: cx + (x - cx) * c - (y - cy) * sn, y: cy + (x - cx) * sn + (y - cy) * c };
  }

  function closedPath(ctx, tool, a, b) {
    var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    var cx = x + w / 2, cy = y + h / 2;
    if (tool === 'rect') { ctx.rect(x, y, w, h); }
    else if (tool === 'ellipse') { ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); }
    else if (tool === 'triangle') { ctx.moveTo(cx, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); }
    else if (tool === 'diamond') { ctx.moveTo(cx, y); ctx.lineTo(x + w, cy); ctx.lineTo(cx, y + h); ctx.lineTo(x, cy); ctx.closePath(); }
    else if (tool === 'star') {
      for (var i = 0; i < 10; i++) {
        var r = i % 2 ? 0.45 : 1, an = -Math.PI / 2 + i * Math.PI / 5;
        var px = cx + Math.cos(an) * (w / 2) * r, py = cy + Math.sin(an) * (h / 2) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
  }

  /* The selection frame of one stroke, in canvas pixels: four corners, the centre and the rotate handle. */
  function frameLocal(s) {
    var b = strokeBBox(s), p1 = worldToLocal({ x: b.minx, y: b.miny }), p2 = worldToLocal({ x: b.maxx, y: b.maxy });
    var pad = Math.ceil(strokeStyleFor(s).width * viewScale() / 2) + 4;
    var x1 = p1.x - pad, y1 = p1.y - pad, x2 = p2.x + pad, y2 = p2.y + pad;
    if (x2 - x1 < 16) { var mx = (x1 + x2) / 2; x1 = mx - 8; x2 = mx + 8; }
    if (y2 - y1 < 16) { var my = (y1 + y2) / 2; y1 = my - 8; y2 = my + 8; }
    var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, ang = s.angle || 0;
    var raw = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]], corners = [];
    for (var i = 0; i < 4; i++) corners.push(ang ? rotPt(raw[i][0], raw[i][1], cx, cy, ang) : { x: raw[i][0], y: raw[i][1] });
    var rh = rotPt(cx, y1 - 28, cx, cy, ang);
    return { corners: corners, c: { x: cx, y: cy }, rot: rh, ang: ang };
  }

  /* Issue 74: a selected arrow shows three handles and nothing else. Hollow squares at the start and the end move the ends.
     The filled square in the middle bends the curve. A dotted guide joins them so you can see what each one pulls. */
  function arrowHandlesLocal(s) {
    var a = worldToLocal(s.points[0]), b = worldToLocal(s.points[1]);
    var q = bendControl(a.x, a.y, b.x, b.y, s.bend || 0);
    var m = { x: 0.25 * a.x + 0.5 * q.x + 0.25 * b.x, y: 0.25 * a.y + 0.5 * q.y + 0.25 * b.y };
    if (s.angle) { var c = worldToLocal(strokeCenterWorld(s)); a = rotPt(a.x, a.y, c.x, c.y, s.angle); b = rotPt(b.x, b.y, c.x, c.y, s.angle); m = rotPt(m.x, m.y, c.x, c.y, s.angle); }
    return { a: a, b: b, m: m };
  }
  function drawArrowHandles(s, acc, bg) {
    var h = arrowHandlesLocal(s);
    strokeCtx.save();
    strokeCtx.strokeStyle = acc; strokeCtx.lineWidth = 1; strokeCtx.setLineDash([3, 4]);
    strokeCtx.beginPath(); strokeCtx.moveTo(h.a.x, h.a.y); strokeCtx.lineTo(h.m.x, h.m.y); strokeCtx.lineTo(h.b.x, h.b.y); strokeCtx.stroke();
    strokeCtx.setLineDash([]); strokeCtx.lineWidth = 2; strokeCtx.fillStyle = bg;
    strokeCtx.fillRect(h.a.x - 5, h.a.y - 5, 10, 10); strokeCtx.strokeRect(h.a.x - 5, h.a.y - 5, 10, 10);
    strokeCtx.fillRect(h.b.x - 5, h.b.y - 5, 10, 10); strokeCtx.strokeRect(h.b.x - 5, h.b.y - 5, 10, 10);
    strokeCtx.fillStyle = acc; strokeCtx.fillRect(h.m.x - 5.5, h.m.y - 5.5, 11, 11);
    strokeCtx.restore();
  }
  /* A turned arrow becomes a plain one first, so its ends can be dragged without the turn getting in the way. */
  function bakeArrowAngle(s) {
    if (!s.angle) return;
    var c = strokeCenterWorld(s);
    for (var i = 0; i < s.points.length; i++) { var p = rotPt(s.points[i].x, s.points[i].y, c.x, c.y, s.angle); s.points[i].x = p.x; s.points[i].y = p.y; }
    delete s.angle;
  }

  function drawSelectionOverlay() {
    if (!selected.length || !strokeCtx) return;
    var acc = accentColor(), bg = surfaceColor();
    for (var k = 0; k < selected.length; k++) {
      var s = strokes[selected[k]];
      if (!s) continue;
      if (selected.length === 1 && s.tool === 'arrow' && s.points.length >= 2) { drawArrowHandles(s, acc, bg); continue; }
      var f = frameLocal(s), c = f.corners;
      strokeCtx.save();
      strokeCtx.strokeStyle = acc; strokeCtx.lineWidth = 1; strokeCtx.setLineDash([4, 3]);
      strokeCtx.beginPath(); strokeCtx.moveTo(c[0].x, c[0].y);
      for (var i = 1; i < 4; i++) strokeCtx.lineTo(c[i].x, c[i].y);
      strokeCtx.closePath(); strokeCtx.stroke(); strokeCtx.setLineDash([]);
      /* crop marks: a short L at every corner, drawn along the frame edges */
      strokeCtx.lineWidth = 2;
      for (var j = 0; j < 4; j++) {
        var cur = c[j], nx = c[(j + 1) % 4], pv = c[(j + 3) % 4];
        var d1 = Math.hypot(nx.x - cur.x, nx.y - cur.y) || 1, d2 = Math.hypot(pv.x - cur.x, pv.y - cur.y) || 1;
        strokeCtx.beginPath();
        strokeCtx.moveTo(cur.x + (nx.x - cur.x) / d1 * 9, cur.y + (nx.y - cur.y) / d1 * 9);
        strokeCtx.lineTo(cur.x, cur.y);
        strokeCtx.lineTo(cur.x + (pv.x - cur.x) / d2 * 9, cur.y + (pv.y - cur.y) / d2 * 9);
        strokeCtx.stroke();
      }
      if (selected.length === 1) {
        var topMid = { x: (c[0].x + c[1].x) / 2, y: (c[0].y + c[1].y) / 2 };
        strokeCtx.lineWidth = 1.5;
        strokeCtx.beginPath(); strokeCtx.moveTo(topMid.x, topMid.y); strokeCtx.lineTo(f.rot.x, f.rot.y); strokeCtx.stroke();
        strokeCtx.fillStyle = bg;
        strokeCtx.beginPath(); strokeCtx.arc(f.rot.x, f.rot.y, 5.5, 0, Math.PI * 2); strokeCtx.fill(); strokeCtx.stroke();
        for (var h = 0; h < 4; h++) { strokeCtx.fillRect(c[h].x - 4.5, c[h].y - 4.5, 9, 9); strokeCtx.strokeRect(c[h].x - 4.5, c[h].y - 4.5, 9, 9); }
        var bph = bendHandleLocal(s);
        if (bph) {
          /* The bend handle: a small diamond on the middle of the arrow. Drag it sideways to curve the arrow. */
          strokeCtx.beginPath(); strokeCtx.moveTo(bph.x, bph.y - 6); strokeCtx.lineTo(bph.x + 6, bph.y); strokeCtx.lineTo(bph.x, bph.y + 6); strokeCtx.lineTo(bph.x - 6, bph.y); strokeCtx.closePath();
          strokeCtx.fill(); strokeCtx.stroke();
        }
      }
      strokeCtx.restore();
    }
  }

  /* The outline of a closed shape in world units, so clicks follow the real shape (a star's points, a triangle's
     slopes), not only its box. */
  function shapePolyWorld(s) {
    var a = s.points[0], b = s.points[1];
    var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    var cx = x + w / 2, cy = y + h / 2, poly = [], i;
    if (s.tool === 'rect') poly = [{ x: x, y: y }, { x: x + w, y: y }, { x: x + w, y: y + h }, { x: x, y: y + h }];
    else if (s.tool === 'triangle') poly = [{ x: cx, y: y }, { x: x + w, y: y + h }, { x: x, y: y + h }];
    else if (s.tool === 'diamond') poly = [{ x: cx, y: y }, { x: x + w, y: cy }, { x: cx, y: y + h }, { x: x, y: cy }];
    else if (s.tool === 'ellipse') { for (i = 0; i < 32; i++) { var t = i / 32 * Math.PI * 2; poly.push({ x: cx + Math.cos(t) * w / 2, y: cy + Math.sin(t) * h / 2 }); } }
    else if (s.tool === 'star') { for (i = 0; i < 10; i++) { var r = i % 2 ? 0.45 : 1, an = -Math.PI / 2 + i * Math.PI / 5; poly.push({ x: cx + Math.cos(an) * w / 2 * r, y: cy + Math.sin(an) * h / 2 * r }); } }
    return poly;
  }
  function pointInPoly(px, py, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      if (((poly[i].y > py) !== (poly[j].y > py)) && (px < (poly[j].x - poly[i].x) * (py - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x)) inside = !inside;
    }
    return inside;
  }

  function hitStroke(wx, wy) {
    var vp = KanvazCanvas.getViewport(), sc = vp.scale || 1, tol = 7 / sc;
    for (var i = strokes.length - 1; i >= 0; i--) {
      var s = strokes[i];
      if (!s.points.length) continue;
      if (skipBack && s.back) continue;   /* a drawing behind the cards cannot be picked through a card */
      var c = strokeCenterWorld(s), q = s.angle ? rotPt(wx, wy, c.x, c.y, -s.angle) : { x: wx, y: wy };
      var reach = tol + strokeStyleFor(s).width / 2;
      if (CLOSED.indexOf(s.tool) !== -1 && s.points.length >= 2) {
        var poly = shapePolyWorld(s);
        if (s.fill && pointInPoly(q.x, q.y, poly)) return i;
        for (var e = 0; e < poly.length; e++) {
          if (distToSegment(q, poly[e], poly[(e + 1) % poly.length]) <= reach) return i;
        }
        continue;
      }
      var pts = (s.tool === 'arrow' && s.bend && s.points.length >= 2) ? curvePoints(s.points[0], s.points[1], s.bend, 16) : s.points;
      if (pts.length === 1) { if (Math.hypot(q.x - pts[0].x, q.y - pts[0].y) <= reach) return i; continue; }
      for (var j = 0; j < pts.length - 1; j++) {
        if (distToSegment(q, pts[j], pts[j + 1]) <= reach) return i;
      }
    }
    return -1;
  }

  /* Where the bend handle of a selected arrow sits, in canvas pixels: the middle of the curve, turned with the stroke. */
  function bendHandleLocal(s) {
    if (s.tool !== 'arrow' || s.points.length < 2) return null;
    var a = worldToLocal(s.points[0]), b = worldToLocal(s.points[1]);
    var q = bendControl(a.x, a.y, b.x, b.y, s.bend || 0);
    var m = { x: 0.25 * a.x + 0.5 * q.x + 0.25 * b.x, y: 0.25 * a.y + 0.5 * q.y + 0.25 * b.y };
    if (s.angle) { var c = worldToLocal(strokeCenterWorld(s)); m = rotPt(m.x, m.y, c.x, c.y, s.angle); }
    return m;
  }

  function hitHandle(lp) {
    if (selected.length !== 1) return null;
    var s = strokes[selected[0]];
    if (!s) return null;
    if (s.tool === 'arrow' && s.points.length >= 2) {
      var ah = arrowHandlesLocal(s);
      if (Math.hypot(lp.sx - ah.m.x, lp.sy - ah.m.y) <= HANDLE) return { kind: 'bend' };
      if (Math.hypot(lp.sx - ah.a.x, lp.sy - ah.a.y) <= HANDLE) return { kind: 'arrowStart' };
      if (Math.hypot(lp.sx - ah.b.x, lp.sy - ah.b.y) <= HANDLE) return { kind: 'arrowEnd' };
      return null;
    }
    var f = frameLocal(s);
    if (Math.hypot(lp.sx - f.rot.x, lp.sy - f.rot.y) <= HANDLE) return { kind: 'rotate', f: f };
    var bh = bendHandleLocal(s);
    if (bh && Math.hypot(lp.sx - bh.x, lp.sy - bh.y) <= HANDLE) return { kind: 'bend', f: f };
    /* 9.9.2 (beta lab issue 4): the corners work on a turned shape too. */
    for (var i = 0; i < 4; i++) if (Math.hypot(lp.sx - f.corners[i].x, lp.sy - f.corners[i].y) <= HANDLE) return { kind: 'resize', corner: i, f: f };
    return null;
  }

  function snapshotPoints(s) {
    var o = [];
    for (var i = 0; i < s.points.length; i++) o.push({ x: s.points[i].x, y: s.points[i].y });
    return o;
  }

  function beginGesture(kind, e, extra) {
    var lp = localPoint(e);
    gesture = { kind: kind, sx0: lp.sx, sy0: lp.sy, moved: false, snaps: [], angs: [], extra: extra || null };
    for (var i = 0; i < selected.length; i++) {
      var s = strokes[selected[i]];
      gesture.snaps.push(snapshotPoints(s));
      gesture.angs.push(s.angle || 0);
    }
    document.addEventListener('pointermove', onGestureMove, true);
    document.addEventListener('pointerup', onGestureEnd, true);
    document.addEventListener('pointercancel', onGestureEnd, true);
  }

  function onGestureMove(e) {
    if (!gesture) return;
    var lp = localPoint(e), sc = KanvazCanvas.getViewport().scale || 1, i, s;
    if (Math.abs(lp.sx - gesture.sx0) + Math.abs(lp.sy - gesture.sy0) > 2) gesture.moved = true;
    if (gesture.kind === 'move') {
      var dx = (lp.sx - gesture.sx0) / sc, dy = (lp.sy - gesture.sy0) / sc;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      for (i = 0; i < selected.length; i++) {
        s = strokes[selected[i]];
        for (var j = 0; j < s.points.length; j++) { s.points[j].x = gesture.snaps[i][j].x + dx; s.points[j].y = gesture.snaps[i][j].y + dy; }
      }
    } else if (gesture.kind === 'rotate') {
      var f0 = gesture.extra, a0 = Math.atan2(gesture.sy0 - f0.c.y, gesture.sx0 - f0.c.x), a1 = Math.atan2(lp.sy - f0.c.y, lp.sx - f0.c.x);
      var na = gesture.angs[0] + (a1 - a0) * 180 / Math.PI;
      na = ((na % 360) + 360) % 360;
      if (e.shiftKey) na = (Math.round(na / 15) * 15) % 360;
      strokes[selected[0]].angle = Math.round(na * 10) / 10;
    } else if (gesture.kind === 'arrowStart' || gesture.kind === 'arrowEnd') {
      s = strokes[selected[0]];
      var ei = gesture.kind === 'arrowStart' ? 0 : 1, oi = 1 - ei, wp2 = toWorld(lp.sx, lp.sy), fixed = s.points[oi];
      if (e.shiftKey) {   /* hold Shift to keep the arrow on a 15 degree step */
        var vx = wp2.x - fixed.x, vy = wp2.y - fixed.y, len = Math.hypot(vx, vy), an = Math.round(Math.atan2(vy, vx) / (Math.PI / 12)) * (Math.PI / 12);
        wp2 = { x: fixed.x + Math.cos(an) * len, y: fixed.y + Math.sin(an) * len };
      }
      s.points[ei].x = wp2.x; s.points[ei].y = wp2.y;
    } else if (gesture.kind === 'bend') {
      s = strokes[selected[0]];
      var pa = s.points[0], pb = s.points[1], wq = toWorld(lp.sx, lp.sy);
      if (s.angle) { var cw = strokeCenterWorld(s); wq = rotPt(wq.x, wq.y, cw.x, cw.y, -s.angle); }
      var bdx = pb.x - pa.x, bdy = pb.y - pa.y, blen2 = bdx * bdx + bdy * bdy;
      if (blen2 > 1) {
        var bv = 2 * ((wq.x - (pa.x + pb.x) / 2) * -bdy + (wq.y - (pa.y + pb.y) / 2) * bdx) / blen2;
        if (e.shiftKey) bv = 0;   /* Shift puts it straight again */
        if (Math.abs(bv) < 0.02) bv = 0;
        s.bend = Math.max(-2, Math.min(2, Math.round(bv * 100) / 100));
      }
    } else if (gesture.kind === 'resize') {
      s = strokes[selected[0]];
      var snap = gesture.snaps[0], b0 = { minx: Infinity, miny: Infinity, maxx: -Infinity, maxy: -Infinity };
      for (i = 0; i < snap.length; i++) {
        if (snap[i].x < b0.minx) b0.minx = snap[i].x; if (snap[i].x > b0.maxx) b0.maxx = snap[i].x;
        if (snap[i].y < b0.miny) b0.miny = snap[i].y; if (snap[i].y > b0.maxy) b0.maxy = snap[i].y;
      }
      var cn = gesture.extra.corner, fixedX = (cn === 0 || cn === 3) ? b0.maxx : b0.minx, fixedY = (cn === 0 || cn === 1) ? b0.maxy : b0.miny;
      var wp = toWorld(lp.sx, lp.sy);
      var rang = s.angle || 0, c0w = { x: (b0.minx + b0.maxx) / 2, y: (b0.miny + b0.maxy) / 2 };
      /* A turned shape is resized in its own unturned axes: bring the pointer back into them first. */
      if (rang) wp = rotPt(wp.x, wp.y, c0w.x, c0w.y, -rang);
      if (e.shiftKey && b0.maxx > b0.minx && b0.maxy > b0.miny) {
        var ar = (b0.maxx - b0.minx) / (b0.maxy - b0.miny), ddx = wp.x - fixedX, ddy = wp.y - fixedY;
        if (Math.abs(ddx) / ar > Math.abs(ddy)) ddy = (ddy < 0 ? -1 : 1) * Math.abs(ddx) / ar; else ddx = (ddx < 0 ? -1 : 1) * Math.abs(ddy) * ar;
        wp = { x: fixedX + ddx, y: fixedY + ddy };
      }
      var nminx = Math.min(fixedX, wp.x), nmaxx = Math.max(fixedX, wp.x), nminy = Math.min(fixedY, wp.y), nmaxy = Math.max(fixedY, wp.y);
      var ow = b0.maxx - b0.minx, oh = b0.maxy - b0.miny;
      for (i = 0; i < snap.length; i++) {
        s.points[i].x = ow > 0.0001 ? nminx + (snap[i].x - b0.minx) / ow * (nmaxx - nminx) : snap[i].x;
        s.points[i].y = oh > 0.0001 ? nminy + (snap[i].y - b0.miny) / oh * (nmaxy - nminy) : snap[i].y;
      }
      if (rang) {
        /* The shape turns about the centre of its box, and the box has changed. Slide the points so the corner
           opposite the handle stays exactly where it was on the board. */
        var nb = { minx: Infinity, miny: Infinity, maxx: -Infinity, maxy: -Infinity };
        for (i = 0; i < s.points.length; i++) {
          if (s.points[i].x < nb.minx) nb.minx = s.points[i].x; if (s.points[i].x > nb.maxx) nb.maxx = s.points[i].x;
          if (s.points[i].y < nb.miny) nb.miny = s.points[i].y; if (s.points[i].y > nb.maxy) nb.maxy = s.points[i].y;
        }
        var c1w = { x: (nb.minx + nb.maxx) / 2, y: (nb.miny + nb.maxy) / 2 };
        var Fw = rotPt(fixedX, fixedY, c0w.x, c0w.y, rang), F2 = rotPt(fixedX, fixedY, c1w.x, c1w.y, rang);
        for (i = 0; i < s.points.length; i++) { s.points[i].x += Fw.x - F2.x; s.points[i].y += Fw.y - F2.y; }
      }
    }
    syncStyleBar();
    requestRedraw();
  }

  function onGestureEnd() {
    document.removeEventListener('pointermove', onGestureMove, true);
    document.removeEventListener('pointerup', onGestureEnd, true);
    document.removeEventListener('pointercancel', onGestureEnd, true);
    var g = gesture;
    gesture = null;
    if (g && g.moved) markDirty();
  }

  function bindSelect() {
    var container = document.getElementById('canvas-container');
    if (!container) return;
    container.addEventListener('pointerdown', function(e) {
      if (!active || currentTool !== 'select' || e.button !== 0 || !strokes.length) return;
      if (e.target && e.target.closest && e.target.closest('#island, #stroke-style-bar, button, input, select, textarea, [contenteditable="true"]')) return;
      if (KanvazCanvas.isPanGesture && KanvazCanvas.isPanGesture(e)) return;   /* Space, Hand or the pan key moves the view */
      var lp = localPoint(e), h = hitHandle(lp), additive = e.ctrlKey || e.metaKey || e.shiftKey;
      if (h) {
        e.preventDefault(); e.stopPropagation();
        if (h.kind === 'bend' || h.kind === 'arrowStart' || h.kind === 'arrowEnd') bakeArrowAngle(strokes[selected[0]]);
        beginGesture(h.kind, e, h.kind === 'rotate' ? h.f : { corner: h.corner });
        return;
      }
      skipBack = !!(e.target && e.target.closest && e.target.closest('.card'));
      var wp = toWorld(lp.sx, lp.sy), hit = hitStroke(wp.x, wp.y);
      skipBack = false;
      if (hit < 0) {
        if (selected.length && !additive) { selected = []; syncStyleBar(); requestRedraw(); }
        return;
      }
      e.preventDefault(); e.stopPropagation();
      var at = selected.indexOf(hit);
      if (additive) { if (at > -1) selected.splice(at, 1); else selected.push(hit); }
      else if (at < 0) selected = [hit];
      if (selected.indexOf(hit) < 0) { syncStyleBar(); requestRedraw(); return; }
      if (typeof KanvazCards !== 'undefined' && KanvazCards.deselectAll) KanvazCards.deselectAll();
      syncStyleBar();
      requestRedraw();
      beginGesture('move', e);
    }, true);

    container.addEventListener('pointermove', function(e) {
      if (!active || currentTool !== 'select' || gesture || !strokes.length || e.buttons) return;
      var lp = localPoint(e), h = hitHandle(lp);
      var cur = '';
      if (h) cur = h.kind === 'rotate' ? 'grab' : (h.kind === 'bend' ? 'move' : (h.kind === 'arrowStart' || h.kind === 'arrowEnd') ? 'crosshair' : 'nwse-resize');
      else { var wp = toWorld(lp.sx, lp.sy); skipBack = !!(e.target && e.target.closest && e.target.closest('.card')); if (hitStroke(wp.x, wp.y) > -1) cur = 'move'; skipBack = false; }
      if (container.style.cursor !== cur) container.style.cursor = cur;
    });
  }

  function hasSelection() { return selected.length > 0; }
  function clearSelection() {
    if (!selected.length) return;
    selected = [];
    syncStyleBar();
    requestRedraw();
  }
  function deleteSelected() {
    if (!selected.length) return false;
    var idx = selected.slice().sort(function(a, b) { return b - a; });
    for (var i = 0; i < idx.length; i++) strokes.splice(idx[i], 1);
    selected = [];
    syncStyleBar();
    drawCommittedOnly();
    markDirty();
    return true;
  }

  /* ── The style bar: shapes, fill, thickness, angle, colour. It shows while a draw tool is armed or a stroke
     is selected, under the island. ── */

  var penPSum = 0, penPN = 0, penErasing = false;
  var styleBar = null, currentFill = true, currentFillColor = '', currentFillAlpha = 28, currentBack = false, currentHead = 'open', currentTail = 'none', currentOutline = '#000000', currentOutlineW = 0, currentHeadSize = 12;

  function buildStyleBar() {
    var container = document.getElementById('canvas-container');
    if (!container || document.getElementById('stroke-style-bar')) return;
    var sv = function(inner) { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>'; };
    var shapes = [
      ['rect', 'Rectangle (5)', '<rect width="18" height="18" x="3" y="3" rx="2"/>'],
      ['ellipse', 'Ellipse (6)', '<circle cx="12" cy="12" r="10"/>'],
      ['triangle', 'Triangle', '<path d="M13.73 4a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>'],
      ['diamond', 'Diamond', '<path d="M2.7 10.3a2.41 2.41 0 0 0 0 3.41l7.59 7.59a2.41 2.41 0 0 0 3.41 0l7.59-7.59a2.41 2.41 0 0 0 0-3.41l-7.59-7.59a2.41 2.41 0 0 0-3.41 0Z"/>'],
      ['star', 'Star', '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>']
    ];
    var bar = document.createElement('div');
    bar.id = 'stroke-style-bar';
    bar.className = 'ssb';
    bar.hidden = true;
    var h = '<div class="ssb-shapes">';
    for (var i = 0; i < shapes.length; i++) h += '<button type="button" class="scratch-tool-btn" data-tool="' + shapes[i][0] + '" title="' + shapes[i][1] + '">' + sv(shapes[i][2]) + '</button>';
    h += '</div><label class="ssb-fill"><input type="checkbox" id="ssb-fill"><span>Fill</span></label>' +
      '<label class="ssb-fill" id="ssb-bkwrap" title="Draw this behind the pictures and text on the board"><input type="checkbox" id="ssb-back"><span>Behind cards</span></label>' +
      '<label class="ssb-f" id="ssb-fcwrap"><span>Fill colour</span><input type="color" id="ssb-fc" class="scratch-color-swatch" title="Fill colour"></label>' +
      '<label class="ssb-f" id="ssb-fawrap"><span>Fill opacity</span><input type="number" id="ssb-fa" min="5" max="100" step="5"></label>' +
      '<label class="ssb-f" id="ssb-hdwrap"><span>Arrow head</span><select id="ssb-hd"><option value="open">Open</option><option value="filled">Filled</option><option value="dot">Dot</option><option value="none">None</option></select></label>' +
      '<label class="ssb-f" id="ssb-tlwrap"><span>Arrow start</span><select id="ssb-tl"><option value="none">None</option><option value="open">Open</option><option value="filled">Filled</option><option value="dot">Dot</option></select></label>' +
      '<label class="ssb-f" id="ssb-hswrap"><span>Head size</span><input type="number" id="ssb-hs" min="6" max="300" step="1"></label>' +
      '<label class="ssb-f" id="ssb-olwrap"><span>Outline</span><input type="color" id="ssb-ol" class="scratch-color-swatch" title="Outline colour"></label>' +
      '<label class="ssb-f" id="ssb-owwrap"><span>Outline width</span><input type="number" id="ssb-ow" min="0" max="60" step="1"></label>' +
      '<label class="ssb-f" id="ssb-cvwrap"><span>Curve</span><input type="number" id="ssb-cv" min="-100" max="100" step="5"></label>' +
      '<label class="ssb-f"><span>Thickness</span><input type="number" id="ssb-thk" min="' + MIN_WIDTH + '" max="' + MAX_WIDTH + '" step="1"></label>' +
      '<label class="ssb-f" id="ssb-angwrap"><span>Angle</span><input type="number" id="ssb-ang" min="0" max="359" step="1"></label>' +
      '<input type="color" id="ssb-col" class="scratch-color-swatch" title="Outline colour">';
    bar.innerHTML = h;
    container.appendChild(bar);
    styleBar = bar;

    function apply(kind, v, commit) {
      if (selected.length) {
        for (var i = 0; i < selected.length; i++) {
          var s = strokes[selected[i]];
          if (!s) continue;
          if (kind === 'w') s.width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, v));
          else if (kind === 'a') s.angle = ((v % 360) + 360) % 360;
          else if (kind === 'f') s.fill = !!v;
          else if (kind === 'bk') { if (v) s.back = true; else delete s.back; }
          else if (kind === 'c') s.color = v;
          else if (kind === 'fc') s.fillColor = v;
          else if (kind === 'fa') s.fillAlpha = Math.max(5, Math.min(100, Math.round(v)));
          else if (kind === 'hd') s.head = v;
          else if (kind === 'tl') { s.tail = v; if (v === 'none') delete s.tail; }
          else if (kind === 'ol') s.outlineColor = v;
          else if (kind === 'ow') { s.outlineW = Math.max(0, Math.min(60, v)); if (!s.outlineW) delete s.outlineW; else if (!s.outlineColor) s.outlineColor = '#000000'; }
          else if (kind === 'hs') s.headSize = Math.max(6, Math.min(300, v));
          else if (kind === 'cv') { s.bend = Math.max(-1, Math.min(1, v / 100)); if (!s.bend) delete s.bend; }
        }
        requestRedraw();
        if (commit) markDirty();
      } else {
        if (kind === 'w') setWidth(v); else if (kind === 'f') currentFill = !!v; else if (kind === 'bk') currentBack = !!v; else if (kind === 'c') setColor(v);
        else if (kind === 'fc') currentFillColor = v;
        else if (kind === 'fa') currentFillAlpha = Math.max(5, Math.min(100, Math.round(v)));
        else if (kind === 'hd') currentHead = v;
        else if (kind === 'tl') currentTail = v;
        else if (kind === 'ol') currentOutline = v;
        else if (kind === 'ow') currentOutlineW = Math.max(0, Math.min(60, v));
        else if (kind === 'hs') currentHeadSize = Math.max(6, Math.min(300, v));
      }
    }
    var thk = document.getElementById('ssb-thk'), ang = document.getElementById('ssb-ang'), fil = document.getElementById('ssb-fill'), col = document.getElementById('ssb-col');
    thk.addEventListener('input', function() { var v = parseFloat(thk.value); if (isFinite(v)) apply('w', v, false); });
    thk.addEventListener('change', function() { var v = parseFloat(thk.value); if (isFinite(v)) apply('w', v, true); });
    ang.addEventListener('input', function() { var v = parseFloat(ang.value); if (isFinite(v)) apply('a', v, false); });
    ang.addEventListener('change', function() { var v = parseFloat(ang.value); if (isFinite(v)) apply('a', v, true); });
    fil.addEventListener('change', function() { apply('f', fil.checked, true); syncStyleBar(); });
    var bkEl = document.getElementById('ssb-back');
    bkEl.addEventListener('change', function() { apply('bk', bkEl.checked, true); if (selected.length) drawCommittedOnly(); });
    var fc = document.getElementById('ssb-fc'), fa = document.getElementById('ssb-fa'), hd = document.getElementById('ssb-hd'), hs = document.getElementById('ssb-hs');
    fc.addEventListener('input', function() { apply('fc', fc.value, false); });
    fc.addEventListener('change', function() { apply('fc', fc.value, true); });
    fa.addEventListener('input', function() { var v = parseFloat(fa.value); if (isFinite(v)) apply('fa', v, false); });
    fa.addEventListener('change', function() { var v = parseFloat(fa.value); if (isFinite(v)) apply('fa', v, true); });
    hd.addEventListener('change', function() { apply('hd', hd.value, true); });
    var olEl = document.getElementById('ssb-ol'), owEl = document.getElementById('ssb-ow');
    olEl.addEventListener('input', function() { apply('ol', olEl.value, false); });
    olEl.addEventListener('change', function() { apply('ol', olEl.value, true); });
    owEl.addEventListener('input', function() { var v = parseFloat(owEl.value); if (isFinite(v)) apply('ow', v, false); });
    owEl.addEventListener('change', function() { var v = parseFloat(owEl.value); if (isFinite(v)) apply('ow', v, true); });
    var tlEl = document.getElementById('ssb-tl');
    tlEl.addEventListener('change', function() { apply('tl', tlEl.value, true); });
    var cvEl = document.getElementById('ssb-cv');
    cvEl.addEventListener('input', function() { var v = parseFloat(cvEl.value); if (isFinite(v)) apply('cv', v, false); });
    cvEl.addEventListener('change', function() { var v = parseFloat(cvEl.value); if (isFinite(v)) apply('cv', v, true); });
    hs.addEventListener('input', function() { var v = parseFloat(hs.value); if (isFinite(v)) apply('hs', v, false); });
    hs.addEventListener('change', function() { var v = parseFloat(hs.value); if (isFinite(v)) apply('hs', v, true); });
    col.addEventListener('input', function() { apply('c', col.value, false); });
    col.addEventListener('change', function() { apply('c', col.value, true); });
    bar.addEventListener('pointerdown', function(e) { e.stopPropagation(); });
    bar.addEventListener('click', function(e) {
      if (e.target.closest && e.target.closest('[data-tool]') && typeof KanvazIsland !== 'undefined' && KanvazIsland.setHand) KanvazIsland.setHand(false);
    });
  }

  function syncStyleBar() {
    if (!styleBar) return;
    var show = active && (selected.length > 0 || (currentTool !== 'select' && currentTool !== 'eraser'));
    styleBar.hidden = !show;
    if (!show) return;
    var s = selected.length ? strokes[selected[0]] : null;
    var thk = document.getElementById('ssb-thk'), ang = document.getElementById('ssb-ang'), fil = document.getElementById('ssb-fill'), col = document.getElementById('ssb-col');
    if (document.activeElement !== thk) thk.value = Math.round(s ? (s.width || DEFAULT_WIDTH) : currentWidth);
    if (document.activeElement !== ang) ang.value = Math.round(s ? (s.angle || 0) : 0);
    fil.checked = s ? !!s.fill : currentFill;
    document.getElementById('ssb-back').checked = s ? !!s.back : currentBack;
    col.value = (s ? s.color : currentColor) || '#7C5CFC';
    document.getElementById('ssb-angwrap').style.display = s ? '' : 'none';
    var closed = s ? CLOSED.indexOf(s.tool) !== -1 : CLOSED.indexOf(currentTool) !== -1;
    fil.parentNode.style.display = closed ? '' : 'none';
    var fcEl = document.getElementById('ssb-fc'), faEl = document.getElementById('ssb-fa'), hdEl = document.getElementById('ssb-hd'), hsEl = document.getElementById('ssb-hs');
    var isFilled = closed && fil.checked, isArrow = s ? s.tool === 'arrow' : currentTool === 'arrow';
    document.getElementById('ssb-fcwrap').style.display = isFilled ? '' : 'none';
    document.getElementById('ssb-fawrap').style.display = isFilled ? '' : 'none';
    document.getElementById('ssb-hdwrap').style.display = isArrow ? '' : 'none';
    document.getElementById('ssb-tlwrap').style.display = isArrow ? '' : 'none';
    document.getElementById('ssb-olwrap').style.display = isArrow ? '' : 'none';
    document.getElementById('ssb-owwrap').style.display = isArrow ? '' : 'none';
    document.getElementById('ssb-ol').value = (s ? s.outlineColor : currentOutline) || '#000000';
    if (document.activeElement !== document.getElementById('ssb-ow')) document.getElementById('ssb-ow').value = s ? (s.outlineW || 0) : currentOutlineW;
    document.getElementById('ssb-tl').value = s ? (s.tail || 'none') : currentTail;
    document.getElementById('ssb-hswrap').style.display = isArrow ? '' : 'none';
    /* Curve only for a selected arrow: a new arrow is drawn straight and bent afterwards. */
    document.getElementById('ssb-cvwrap').style.display = (s && s.tool === 'arrow') ? '' : 'none';
    var cvBox = document.getElementById('ssb-cv');
    if (s && document.activeElement !== cvBox) cvBox.value = Math.round((s.bend || 0) * 100);
    fcEl.value = (s ? (s.fillColor || s.color) : (currentFillColor || currentColor)) || '#7C5CFC';
    if (document.activeElement !== faEl) faEl.value = s ? (s.fillAlpha || 28) : currentFillAlpha;
    hdEl.value = s ? (s.head || 'open') : currentHead;
    if (document.activeElement !== hsEl) hsEl.value = s ? (s.headSize || 12) : currentHeadSize;
  }

  function bindDrawing() {
    strokeCanvas.addEventListener('pointerdown', function(e) {
      /* Bug fix (found live): this never checked which button was
         pressed, so a middle-mouse or right-mouse drag while a tool was
         armed drew a stroke too — middle-drag is supposed to be blocked
         entirely (matches canvas.js's own middle-mouse pan, which IS
         correctly blocked while a tool is armed; drawing on top of that
         block defeats the point), and right-click is reserved for a
         future context menu, not a stray line. Left button / primary
         touch or pen contact only (e.button 0), same convention
         canvas.js's own pan logic already uses throughout. */
      var penRole = (typeof KanvazPenTouch !== 'undefined') ? KanvazPenTouch.penRole(e) : null;
      if (!active || currentTool === 'select' || (e.button !== 0 && !(e.pointerType === 'pen' && penRole)) || strokeCanvas.style.pointerEvents !== 'auto') return;
      if (typeof KanvazCanvas !== 'undefined' && ((KanvazCanvas.isPanGesture && KanvazCanvas.isPanGesture(e)) || (KanvazCanvas.isZoomGesture && KanvazCanvas.isZoomGesture(e)))) return;   /* left for canvas.js to pan or zoom */
      if (penRole === 'pan' || penRole === 'rightclick') return;   /* the side button is not for drawing */
      e.preventDefault();
      var lp = localPoint(e);
      isDrawing = true;
      penPSum = 0; penPN = 0;
      penErasing = (penRole === 'erase');
      if (currentTool === 'eraser' || penErasing) {
        selected = [];
        if (eraseAt(lp.sx, lp.sy)) { drawCommittedOnly(); markDirty(); }
      } else {
        var wp = toWorld(lp.sx, lp.sy);
        if (currentTool === 'pen' || currentTool === 'highlighter') {
          var k0 = pressureK(e);
          if (k0 !== null) wp.k = k0;
          livePoints = [wp];
          lastLivePoint = wp;
        } else {
          drawStart = wp;
          liveEnd = wp;
          drawCommittedOnly();
          committedSnapshot = strokeCtx.getImageData(0, 0, strokeCanvas.width, strokeCanvas.height);
        }
      }
      /* setPointerCapture can throw (InvalidPointerId) if the browser's
         internal pointer bookkeeping doesn't consider this pointerId
         "active" at the moment it's called, seen from synthetic/
         automated input, not just real mouse/touch. It's purely an
         optimization here (keeps receiving move/up even if the cursor
         leaves the canvas mid-drag); losing it isn't fatal, an uncaught
         exception here would be, so it's not allowed to propagate. */
      try { strokeCanvas.setPointerCapture && strokeCanvas.setPointerCapture(e.pointerId); } catch (err) {}
    });

    strokeCanvas.addEventListener('pointermove', function(e) {
      if (currentTool === 'eraser' && eraserCursorEl && !eraserCursorEl.hidden) {
        eraserCursorEl.style.left = e.clientX + 'px';
        eraserCursorEl.style.top = e.clientY + 'px';
      }
      if (!isDrawing) return;
      var lp = localPoint(e);
      if (e.pointerType === 'pen' && e.pressure > 0) { penPSum += e.pressure; penPN++; }
      if (currentTool === 'eraser' || penErasing) {
        if (eraseAt(lp.sx, lp.sy)) drawCommittedOnly();
        return;
      }
      var wp = toWorld(lp.sx, lp.sy);
      if (currentTool === 'pen' || currentTool === 'highlighter') {
        if (!lastLivePoint) { lastLivePoint = wp; livePoints = livePoints || [wp]; return; }
        /* Issue 72: the screen asks for one event per frame, but a pen or mouse reports many more in that time. Taking every one
           of them puts the points where a fast stroke needs them, so it stays smooth instead of turning into straight pieces. */
        var batch = (typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : null;
        if (!batch || !batch.length) batch = [e];
        for (var bi = 0; bi < batch.length; bi++) {
          var blp = localPoint(batch[bi]), bwp = toWorld(blp.sx, blp.sy);
          var kk = pressureK(batch[bi]);
          if (kk !== null) bwp.k = kk;
          livePoints.push(bwp);
          drawLiveSegment(lastLivePoint, bwp);
          lastLivePoint = bwp;
        }
      } else {
        /* Defensive: drawStart is always set by pointerdown before
           isDrawing becomes true, but a pointermove landing here with it
           still null (a stray/out-of-order event) must not crash the
           renderer over a single missed frame of a live preview. */
        if (!drawStart) return;
        liveEnd = constrainShapePoint(drawStart, wp, currentTool, e.shiftKey);
        if (committedSnapshot) strokeCtx.putImageData(committedSnapshot, 0, 0);
        var ps = liveStrokeShape(); ps.points = [drawStart, liveEnd];
        drawOneStroke(strokeCtx, ps);
      }
    });

    function finish(e) {
      if (!isDrawing) return;
      isDrawing = false;
      if (currentTool === 'eraser' || penErasing) {
        penErasing = false;
        markDirty();
        return;
      }
      if (currentTool === 'pen' || currentTool === 'highlighter') {
        if (livePoints && livePoints.length > 1) {
          var ls = liveStrokeShape(); ls.points = livePoints;
          if (penPN && !hasPressure(livePoints) && typeof KanvazPenTouch !== 'undefined') ls.width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, ls.width * KanvazPenTouch.pressureFactor(penPSum / penPN)));
          strokes.push(ls);
        }
        livePoints = null;
        lastLivePoint = null;
      } else if (drawStart && liveEnd) {
        var dx = liveEnd.x - drawStart.x, dy = liveEnd.y - drawStart.y;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          var ss = liveStrokeShape(); ss.points = [drawStart, liveEnd];
          strokes.push(ss);
          if (CLOSED.indexOf(ss.tool) !== -1 || ss.tool === 'arrow' || ss.tool === 'line') justDrawnShape = true;   /* arrows too, so the bend handle is there at once */
        }
      }
      drawStart = null;
      liveEnd = null;
      committedSnapshot = null;
      /* A new shape is selected at once and the tool goes back to Select, so it can be moved, turned or
         restyled without hunting for the Select tool. */
      if (justDrawnShape) {
        justDrawnShape = false;
        selected = [strokes.length - 1];
        setTool('select');
      }
      drawCommittedOnly();
      markDirty();
    }

    strokeCanvas.addEventListener('pointerup', finish);
    strokeCanvas.addEventListener('pointercancel', finish);

    /* Hide the eraser circle when the pointer leaves the canvas entirely
       (e.g. onto the toolbar/side panel) so it doesn't sit frozen at the
       last position; restored on re-entry if the eraser is still armed. */
    strokeCanvas.addEventListener('pointerleave', function() {
      if (eraserCursorEl) eraserCursorEl.hidden = true;
    });
    strokeCanvas.addEventListener('pointerenter', function() {
      if (eraserCursorEl && currentTool === 'eraser') eraserCursorEl.hidden = false;
    });

    /* Bug fix (found live): right-clicking while a draw/eraser tool was
       armed still opened the normal Board right-click menu (New Note,
       Export board, etc.), canvas.js's own contextmenu handler only
       checks e.target === container/world/gridCanvas, which correctly
       excludes strokeCanvas, so that specific listener was never the
       cause; whatever the exact path, the fix that's actually robust
       regardless of which other listener the event would otherwise
       reach is to stop it right here, at the top of the canvas that's
       supposed to have exclusive control while a tool is armed — same
       principle as the pan-block in canvas.js. In Select mode this
       listener no-ops (isToolArmed() false) and the event passes
       through untouched, same as every other pointer event already
       does, Board view's own right-click menu works exactly as normal
       there. */
    strokeCanvas.addEventListener('contextmenu', function(e) {
      if (isToolArmed()) { e.preventDefault(); e.stopPropagation(); }
    });
  }

  /* Also pushes to the SAME undo/redo history cards/connections already
     share — direct request: an annotate mistake should be a plain Ctrl+Z,
     not something the eraser has to fix by hand. Called only at the same
     commit points markDirty() always was (stroke finish, clear, background
     changes) — never mid-drag, matching every other undo step in the app
     (one push per gesture, not per frame). */
  function refreshEmptyAndGrid() {
    if (typeof KanvazApp !== 'undefined' && KanvazApp.updateEmptyState && typeof KanvazCards !== 'undefined') KanvazApp.updateEmptyState(KanvazCards.getAllIds().length === 0);
    if (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.drawGrid) KanvazCanvas.drawGrid();
  }

  function markDirty() {
    refreshEmptyAndGrid();
    if (typeof KanvazApp !== 'undefined' && KanvazApp.markDirty) KanvazApp.markDirty();
    if (typeof KanvazHistory !== 'undefined' && KanvazHistory.push) KanvazHistory.push();
  }

  /* Keeps properties.js's Scratch Board section in sync whenever the
     TOOLBAR is what changed (a Properties-panel-driven change already
     re-renders itself directly, see refreshIfVisible() there) — same
     guarded refresh() call cards.js/history.js already use for the
     per-card case. */
  function syncProperties() {
    if (typeof KanvazProperties !== 'undefined' && KanvazProperties.isSectionVisible &&
        KanvazProperties.isSectionVisible() && KanvazProperties.refresh) {
      KanvazProperties.refresh();
    }
  }

  /* ── Toolbar ── */

  /* Remembers the last drawing tool so "V" (toggleSelectTool, below) can
     jump back to it, mirrors Illustrator/Photoshop's own "hold/press a
     key to flip to Selection, press again to return to what you were
     doing" convention. Defaults to 'pen' before any tool has ever been
     picked. */
  var lastDrawTool = 'pen';

  function setTool(tool) {
    if (tool !== 'select' && TOOLS.indexOf(tool) === -1) return;
    if (tool !== 'select') lastDrawTool = tool;
    currentTool = tool;
    if (tool === 'select') {
      /* pointer-events:none lets clicks/drags pass straight through to
         #canvas-world/cards below, same as Scratch being fully inactive —
         this is the "canvas behaves exactly like Board view" mode. */
      strokeCanvas.style.pointerEvents = 'none';
      strokeCanvas.style.cursor = '';
    } else {
      strokeCanvas.style.pointerEvents = 'auto';
      /* Crosshair while a draw tool is armed — the same visual convention
         Figma/Canva/FigJam use so it's obvious a click will draw, not
         select/pan. Eraser gets 'none' instead: the real cursor is the
         circle DOM element (updateEraserCursorSize/onEraserMove, below),
         which a plain crosshair would just clutter. */
      strokeCanvas.style.cursor = (tool === 'eraser') ? 'none' : 'crosshair';
    }
    if (eraserCursorEl) {
      if (tool === 'eraser') {
        updateEraserCursorSize();
        eraserCursorEl.hidden = false;
      } else {
        eraserCursorEl.hidden = true;
      }
    }
    var btns = document.querySelectorAll('.scratch-tool-btn[data-tool]');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-tool') === tool) btns[i].classList.add('scratch-tool-active');
      else btns[i].classList.remove('scratch-tool-active');
    }
    syncProperties();
    syncStyleBar();
  }

  /* Diameter tracks eraserRadius() directly, so widening the width slider
     while the eraser is active visibly grows the circle in real time —
     the whole point of showing it at all. */
  function updateEraserCursorSize() {
    if (!eraserCursorEl) return;
    var d = eraserRadius() * 2;
    eraserCursorEl.style.width = d + 'px';
    eraserCursorEl.style.height = d + 'px';
  }

  function bindToolbar() {
    var btns = document.querySelectorAll('.scratch-tool-btn[data-tool]');
    for (var i = 0; i < btns.length; i++) {
      (function(btn) {
        btn.addEventListener('click', function() {
          setTool(btn.getAttribute('data-tool'));
        });
      })(btns[i]);
    }

    /* Every input below routes through the same exported setColor/
       setWidth/setOpacity/setBgColor/setTool functions properties.js's
       Scratch section (added this pass) also calls — one code path for
       both surfaces, so a change made in either place is immediately
       reflected in the other (each setter also calls syncProperties()). */
    var colorSwatch = document.getElementById('scratch-color-swatch');
    if (colorSwatch) {
      colorSwatch.value = currentColor;
      colorSwatch.addEventListener('input', function() { setColor(colorSwatch.value); });
    }

    var widthInput = document.getElementById('scratch-width-input');
    if (widthInput) {
      widthInput.value = currentWidth;
      widthInput.addEventListener('input', function() { setWidth(widthInput.value); });
    }

    var opacityInput = document.getElementById('scratch-opacity-input');
    if (opacityInput) {
      opacityInput.value = Math.round(currentOpacity * 100);
      opacityInput.addEventListener('input', function() { setOpacity(opacityInput.value / 100); });
    }

    var bgSwatch = document.getElementById('scratch-bgcolor-swatch');
    if (bgSwatch) {
      bgSwatch.value = bgColor;
      bgSwatch.addEventListener('input', function() { setBgColor(bgSwatch.value); });
    }

    var accentSwatch = document.getElementById('scratch-accent-color-swatch');
    if (accentSwatch) {
      accentSwatch.addEventListener('input', function() {
        if (bgStyle === 'lines') setLineColor(accentSwatch.value);
        else if (bgStyle === 'grid') setGridColor(accentSwatch.value);
      });
    }

    var bgBtn = document.getElementById('scratch-tool-bgstyle');
    if (bgBtn) bgBtn.addEventListener('click', cycleBgStyle);

    var clearBtn = document.getElementById('scratch-tool-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', confirmClean);
    }

    /* Illustrator/Figma default: Select, not a drawing tool — opening
       Scratch view must not put the user one click away from drawing
       across the whole board by accident. */
    setTool('select');
    updateBgStyleBtn();
  }

  /* ── Persistence — mirrors KanvazMapView.getState()/setState(), wired
     into boards.js's saveCurrentBoardState()/loadBoardState() the same
     way. Camera state is NOT included here: Scratch reuses the same
     KanvazCanvas viewport as Board view (per the Q&A — identical card
     behavior to Board), so canvasTx/canvasTy/canvasScale already cover it. ── */

  function getState() {
    return {
      bgStyle: bgStyle,
      bgColor: bgColor,
      lineAccentColor: lineAccentColor,
      gridAccentColor: gridAccentColor,
      strokes: strokes
    };
  }

  function setState(state) {
    state = state || {};
    bgStyle = BG_STYLES.indexOf(state.bgStyle) !== -1 ? state.bgStyle : 'lines';
    bgColor = state.bgColor || '#1b1b22';
    lineAccentColor = typeof state.lineAccentColor === 'string' ? state.lineAccentColor : null;
    gridAccentColor = typeof state.gridAccentColor === 'string' ? state.gridAccentColor : null;
    strokes = sanitizeStrokes(state.strokes);
    selected = [];
    setTimeout(refreshEmptyAndGrid, 0);
    var bgSwatch = document.getElementById('scratch-bgcolor-swatch');
    if (bgSwatch) bgSwatch.value = bgColor;
    updateBgStyleBtn();
  }

  /* ── Live accessors — used by the toolbar's own inputs (bindToolbar,
     above) and by properties.js's Scratch Board section, so both
     surfaces read/drive the exact same state rather than keeping a
     second copy. Every setter also syncs the toolbar's own DOM control,
     so changing a value from Properties is reflected in the toolbar
     immediately (and vice versa, since the toolbar's own inputs call
     these same setters). ── */

  function getTool() { return currentTool; }

  /* "V" toggle (wired from canvas.js, only while Scratch is active — see
     its own comment) — flips between Select (canvas behaves like Board
     view) and whichever drawing tool was last active, matching
     Illustrator/Photoshop's press-to-select, press-again-to-resume
     convention. */
  function toggleSelectTool() {
    setTool(currentTool === 'select' ? lastDrawTool : 'select');
  }
  function getColor() { return currentColor; }
  function setColor(hex) {
    if (typeof hex !== 'string') return;
    currentColor = hex;
    var el = document.getElementById('scratch-color-swatch');
    if (el) el.value = hex;
  }
  function getWidth() { return currentWidth; }
  function setWidth(v) {
    v = parseFloat(v);
    if (!isFinite(v)) return;
    currentWidth = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, v));
    var el = document.getElementById('scratch-width-input');
    if (el) el.value = currentWidth;
    if (currentTool === 'eraser') updateEraserCursorSize();
  }
  function getOpacity() { return currentOpacity; }
  function setOpacity(v) {
    v = parseFloat(v);
    if (!isFinite(v)) return;
    currentOpacity = Math.max(0.1, Math.min(1, v));
    var el = document.getElementById('scratch-opacity-input');
    if (el) el.value = Math.round(currentOpacity * 100);
  }
  function getBgStyle() { return bgStyle; }
  function setBgStyle(style) {
    if (BG_STYLES.indexOf(style) === -1) return;
    bgStyle = style;
    updateBgStyleBtn();
    requestRedraw();
    markDirty();
    syncProperties();
  }
  function getBgColor() { return bgColor; }
  function setBgColor(hex) {
    if (typeof hex !== 'string') return;
    bgColor = hex;
    var el = document.getElementById('scratch-bgcolor-swatch');
    if (el) el.value = hex;
    requestRedraw();
    markDirty();
  }
  function getLineColor() { return lineAccentColor; }
  function setLineColor(hex) {
    if (typeof hex !== 'string') return;
    lineAccentColor = hex;
    updateBgStyleBtn();
    requestRedraw();
    markDirty();
  }
  function getGridColor() { return gridAccentColor; }
  function setGridColor(hex) {
    if (typeof hex !== 'string') return;
    gridAccentColor = hex;
    updateBgStyleBtn();
    requestRedraw();
    markDirty();
  }
  function getStrokeCount() { return strokes.length; }

  /* ── Export support (cards.js's generateExportCanvas) ──
     Board/selection image export used to have zero awareness of Scratch
     content at all — an exported PNG/JPEG of a board with real strokes on
     it silently left them out, found live by the owner exporting a board
     that was mostly Scratch annotations and getting back what looked like
     a near-blank image (whatever real cards existed, rendered as their
     placeholder box; the strokes themselves nowhere). These two functions
     give cards.js a way to fold Scratch content into the SAME export
     canvas it already builds for cards, without cards.js needing to know anything
     about stroke geometry — it computes its own bounding box/scale (the
     same way it already does for cards) and hands this module a plain
     world-point -> canvas-local-point function to draw through. */

  function getStrokesWorldBounds() {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < strokes.length; i++) {
      var pts = strokes[i].points;
      if (strokes[i].angle && pts.length) {
        var rb = strokeBBox(strokes[i]), rc = strokeCenterWorld(strokes[i]);
        var corners = [[rb.minx, rb.miny], [rb.maxx, rb.miny], [rb.maxx, rb.maxy], [rb.minx, rb.maxy]];
        for (var ci = 0; ci < 4; ci++) {
          var rp = rotPt(corners[ci][0], corners[ci][1], rc.x, rc.y, strokes[i].angle);
          if (rp.x < minX) minX = rp.x; if (rp.y < minY) minY = rp.y; if (rp.x > maxX) maxX = rp.x; if (rp.y > maxY) maxY = rp.y;
        }
      }
      for (var j = 0; j < pts.length; j++) {
        if (pts[j].x < minX) minX = pts[j].x;
        if (pts[j].y < minY) minY = pts[j].y;
        if (pts[j].x > maxX) maxX = pts[j].x;
        if (pts[j].y > maxY) maxY = pts[j].y;
      }
    }
    if (minX === Infinity) return null;
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  function exportRenderStrokes(ctx, mapFn) {
    for (var i = 0; i < strokes.length; i++) drawOneStroke(ctx, strokes[i], mapFn);
  }
  function clearStrokes() {
    strokes = [];
    selected = [];
    drawStrokes();
    markDirty();
    syncProperties();
  }

  /* Bug fix (found live): this used to fall back to window.confirm() — a
     plain OS-native dialog (title bar, native button chrome) that breaks
     the custom UI entirely, something the app has a standing rule
     against anywhere in Kanvaz. There is no KanvazUI.confirm() — the
     app's real confirmation mechanism is KanvazUI.showDialog(title,
     message, buttons), the same one boards.js's "Delete board?" and
     app.js's "Unsaved changes" dialogs already use, so this now calls
     that directly instead of a function that never existed. Shared by
     both the toolbar's own clear button and properties.js's "Clean
     board" button, so there's one call site to keep in sync, not two. */
  function confirmClean() {
    if (!strokes.length) return;
    if (typeof KanvazUI === 'undefined' || !KanvazUI.showDialog) { clearStrokes(); return; }
    KanvazUI.showDialog(
      'Clean board?',
      'This removes every stroke on this Scratch Board. Ctrl+Z brings them back.',
      [
        { label: 'Clean board', cls: 'danger', action: function() { clearStrokes(); } },
        { label: 'Cancel', cls: '', action: function() {} }
      ]
    );
  }

  return {
    init: init,
    setActive: setActive,
    isActive: isActive,
    isToolArmed: isToolArmed,
    redraw: redraw,
    getState: getState,
    setState: setState,
    TOOLS: TOOLS,
    BG_STYLES: BG_STYLES,
    setTool: setTool,
    getTool: getTool,
    toggleSelectTool: toggleSelectTool,
    getColor: getColor,
    setColor: setColor,
    getWidth: getWidth,
    setWidth: setWidth,
    getOpacity: getOpacity,
    setOpacity: setOpacity,
    getBgStyle: getBgStyle,
    setBgStyle: setBgStyle,
    getBgColor: getBgColor,
    setBgColor: setBgColor,
    getLineColor: getLineColor,
    setLineColor: setLineColor,
    getGridColor: getGridColor,
    setGridColor: setGridColor,
    getStrokeCount: getStrokeCount,
    getStrokesWorldBounds: getStrokesWorldBounds,
    exportRenderStrokes: exportRenderStrokes,
    clearStrokes: clearStrokes,
    confirmClean: confirmClean,
    hasSelection: hasSelection,
    clearSelection: clearSelection,
    deleteSelected: deleteSelected
  };

})();
