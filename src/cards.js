/* cards.js — card engine with EVENT DELEGATION
   All mouse interactions (select, drag, resize, video controls, GIF pause,
   right-click menu) are handled by ONE set of listeners bound to `world`
   at init time. Cards are looked up by data-card-id from the live `cards`
   object — never via stale closures over per-element listeners.
   This is the Priority 1 fix from the final audit. */

var KanvazCards = (function() {

  var cards = {};        /* id → card object (single source of truth) */
  var cardCount = 0;
  /* Map View / Home Screen thumbnail cache for 3D model cards (id →
     small JPEG data URL) — session-only, never persisted to the .kanvaz
     file. A dedicated offscreen render pipeline just for thumbnails
     would duplicate loadModelIntoScene()'s whole loader/material/lighting
     setup for a static image nobody's editing; instead this piggybacks
     on the live board viewport's own already-correctly-framed first
     render, captured to a small downsized canvas right after it renders.
     Only populated once a model3d card has actually been viewed in Board
     view this session — callers (map-view.js) must fall back to the
     plain type icon when a card isn't in here yet. */
  var model3DThumbCache = {};
  /* Onion-skin toggle state for video cards (id -> boolean), session-
     only, never persisted — same scoping as the thumbnail cache above.
     Direct feedback: frame-step + onion-skin used to be buttons crammed
     into the card's own already-crowded scrub bar, private closures
     inside buildVideoCard with no way for anything outside that one
     render pass to reach them; moved to the Properties panel (a
     dedicated control surface, not a tiny hover strip on the card
     itself) per direct request. Keyed by id here, rather than staying
     as local closure state, specifically so Properties panel's own
     renderPlaybackSection can drive the same live video element a
     fresh document.getElementById() lookup finds, matching this
     codebase's own established getMediaEl() pattern. */
  var videoOnionState = {};
  var selectedId = null;      /* "primary" selection, the one card that
                                  single-target features (Annotate, Connections,
                                  Properties) act on. Always the last id in
                                  multiSelectedIds when more than one is selected. */
  var multiSelectedIds = [];  /* full multi-select set. Kept in sync with the
                                  '.selected' DOM class by every function that
                                  changes selection (selectCard/selectAll/
                                  deselectAll/clearAll/setMultiSelection). Length
                                  0 or 1 in the common case; >1 after Select
                                  All (Ctrl+A), Ctrl/Cmd-clicking two or more
                                  cards by hand (toggleCardInSelection), or
                                  canvas.js's own marquee/rubber-band drag
                                  select (Ctrl+drag or V-toggled drag on empty
                                  canvas, see canvas.js's setMultiSelection
                                  call), which feeds into this exact same
                                  state. */
  var isolateActive = false;  /* Isolate View (Shift+I, Maya's own binding
                                  for the same feature) — true while every
                                  non-selected card is hidden. See
                                  toggleIsolate() below. */
  var world = null;
  var zCounter = 1;
  /* Direct feedback: "Send to Back doesn't work." Real bug, not a
     misreport — sendToBack() used to hard-set card.z = 0 for every
     card, so sending a SECOND card to back never actually put it
     behind a first card already at 0: CSS breaks z-index ties by DOM/
     paint order (later-appended element wins), not by which action
     happened more recently, so the second card stayed visually on top
     of the first despite both having "sent it to back." bringToFront()
     never had this problem since it always assigns a strictly higher
     ++zCounter than anything before it; backCounter is the same idea
     mirrored downward, so each additional Send to Back is guaranteed
     to land strictly behind every card already there, including ones
     sent to back earlier. */
  var backCounter = 0;

  var CARD_MIN_W = 80;
  var CARD_MIN_H = 80;

  /* v5.2.0 — remembered last-used size per card type, so the next new
     card of a type someone just resized starts at that size instead of
     the fixed default every time. Session-scoped only (in-memory), same
     deliberate scope decision as recentTags below — the pain point is a
     single working session spent creating many cards of one type, not
     remembering preferences across app restarts. Media types (image/
     video/gif/audio) are deliberately excluded: their initial size is
     already driven by the actual file's own dimensions, not a fixed
     default, so "remembering" one file's size would be wrong for the next. */
  var rememberedSizes = {};

  function sizeFor(type, defaultW, defaultH) {
    var r = rememberedSizes[type];
    return r ? { w: r.w, h: r.h } : { w: defaultW, h: defaultH };
  }

  /* Bug-bounty fix (v5.3.0): rememberedSizes and recentTags (declared
     further down) were both introduced as module-
     level state with no reset path — clearAll()/deserialise() run on
     every undo/redo too (see history.js), so resetting them THERE would
     wipe "recently used" mid-editing-session on a plain Ctrl+Z, which is
     wrong in the other direction. This is the dedicated reset for the
     actual board-transition boundary instead: boards.js calls it from
     newBoard() and loadBoardState() (covering switch/open/recovery/
     template-restore — every loadBoardState() call site), never from
     clearAll() itself. Before this fix, resizing a Note on Board A and
     then switching to Board B would have new Notes on B silently inherit
     Board A's size, and B's tag-autocomplete would show A's recent tags
    , a real cross-board leak, not the "session-scoped" (single board)
     behavior the v5.2.0 CHANGELOG entry described. */
  function resetSessionState() {
    rememberedSizes = {};
    recentTags = [];
  }

  /* ── Init ── */

  function init(worldEl) {
    world = worldEl;
    bindDelegatedEvents();
    bindRotateZones();
  }

  /* Rotate like Krita, Photoshop and Illustrator: with a card selected, take hold just outside one of its corners (the
     pointer turns into a curved arrow) and drag. Nothing is drawn on the card, so it takes no room. Shift snaps to 15
     degrees. The Angle box in Properties does the same with numbers. */
  var ROT_RING = 28, ROT_GAP = 5;
  function rotateZoneHit(e) {
    var id = selectedId;
    if (!id || (multiSelectedIds && multiSelectedIds.length > 1)) return null;
    var card = cards[id], el = document.getElementById(id);
    if (!card || !el || card.pinned || card.frame) return null;
    if (typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.isToolArmed && KanvazScratchBoard.isToolArmed()) return null;
    if (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.isHandTool && KanvazCanvas.isHandTool()) return null;
    var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var sc = (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.getScale) ? KanvazCanvas.getScale() : 1;
    var hw = card.w * sc / 2, hh = card.h * sc / 2, rad = -(card.rot || 0) * Math.PI / 180;
    var dx = e.clientX - cx, dy = e.clientY - cy;
    var lx = dx * Math.cos(rad) - dy * Math.sin(rad), ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    var ox = Math.abs(lx) - hw, oy = Math.abs(ly) - hh;
    if (ox < -12 || oy < -12) return null;               /* not near a corner */
    var d = Math.sqrt(Math.max(ox, 0) * Math.max(ox, 0) + Math.max(oy, 0) * Math.max(oy, 0));
    if (ox <= 0 && oy <= 0) return null;                 /* inside the card */
    if (d < ROT_GAP || d > ROT_RING) return null;       /* the gap keeps the resize handle's own spot */
    return { card: card, el: el };
  }
  function bindRotateZones() {
    var box = document.getElementById('canvas-container');
    if (!box) return;
    box.addEventListener('mousemove', function(e) {
      /* Only a selected card has a zone, so most moves cost nothing. No animation frame is used: it paused in a covered window. */
      if (!selectedId) { if (box.classList.contains('rot-zone')) box.classList.remove('rot-zone'); return; }
      var hit = !!rotateZoneHit(e) && !document.body.classList.contains('kz-rotating');
      if (hit !== box.classList.contains('rot-zone')) box.classList.toggle('rot-zone', hit);
    });
    box.addEventListener('mouseleave', function() { box.classList.remove('rot-zone'); });
    box.addEventListener('mousedown', function(e) {
      if (e.button !== 0 || isMouseNav(e)) return;
      var hit = rotateZoneHit(e);
      if (!hit) return;
      e.stopPropagation(); e.preventDefault();
      startRotate(hit.card, hit.el, e);
    }, true);
  }

  /* ══════════════════════════════════════════════════════════════
     EVENT DELEGATION — bound ONCE on `world`, never re-attached.
     Cards are recreated on board load/switch but listeners here
     never need to know about individual card elements at bind time.
     ══════════════════════════════════════════════════════════════ */

  function bindDelegatedEvents() {

    /* ── mousedown: resize handles, video controls, select+drag ── */
    world.addEventListener('mousedown', function(e) {
      if (e.button !== 0) return;
      /* Presentation Mode (app.js) is deliberately read-only — a single
         choke point here, rather than a check threaded through every
         individual drag/resize/delete/rename call site below, since
         this ONE delegated handler is already where every card mouse
         interaction in this app funnels through (see this file's own
         top-of-file docblock). Camera pan/zoom on the empty canvas
         still works (canvas.js's own listeners are untouched), only
         card-level interaction is suppressed. */
      if (typeof KanvazApp !== 'undefined' && ((KanvazApp.isPresentationModeActive && KanvazApp.isPresentationModeActive()) || (KanvazApp.isMoodLockActive && KanvazApp.isMoodLockActive()))) return;
      var target = e.target;

      /* Direct feedback: right-click a card for the context menu, then
         left-click any card afterward — the menu stayed on screen while
         the card underneath still selected/dragged, an accessibility
         bug (the menu becomes unreachable/unusable clutter, not just
         cosmetic). Root cause: app.js's own "close context menu on
         outside click" listener sits on `document`, but every branch
         below this point calls e.stopPropagation() before the event
         ever bubbles that far — a plain card click never reached it.
         Closing it directly here, before any of those branches run,
         fixes every one of them at once instead of patching each
         stopPropagation() call site individually. */
      var openMenu = document.getElementById('context-menu');
      if (openMenu && openMenu.className.indexOf('visible') !== -1 && typeof KanvazUI !== 'undefined' && KanvazUI.hideContextMenu) {
        KanvazUI.hideContextMenu();
      }

      /* Direct feedback: "add pan control like alt + drag left mb, take
         reference from maya", Maya's Alt+drag always means "navigate
         the camera," regardless of what's under the cursor (a resize
         handle, a card, a scrub bar — everything). Bailing out here,
         before any of the specific-target checks below and without
         stopping propagation, lets the event fall through untouched to
         canvas.js's own mousedown handler on the ancestor `container`,
         which is where the actual pan starts (see its matching
         `e.altKey` branch in shouldPan). */
      if (isMouseNav(e, 'pan')) return;

      /* Issue 60: Ctrl+drag zoom (when it is on in Settings) starts from a picture too, so the card leaves this event alone and
         canvas.js handles it. A Ctrl+click that does not move still toggles the card, from canvas.js. */
      if (e.button === 0 && !target.classList.contains('resize-handle')) {
        var zs = (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : null;
        if (zs && zs.ctrlDragZoom && isMouseNav(e, 'zoom')) return;
      }

      /* Resize handle */
      if (target.classList.contains('resize-handle')) {
        e.stopPropagation();
        e.preventDefault();
        var rCardEl = target.closest('.card');
        if (!rCardEl) return;
        var rCard = cards[rCardEl.dataset.cardId];
        if (!rCard) return;
        startResize(rCard, rCardEl, target.dataset.handle, e);
        return;
      }

      /* Video play/pause button */
      var playBtn = target.closest('.media-play-btn');
      if (playBtn) {
        e.stopPropagation();
        toggleVideoPlay(playBtn.closest('.card'));
        return;
      }

      /* Video mute button */
      var muteBtn = target.closest('.media-mute-btn');
      if (muteBtn) {
        e.stopPropagation();
        toggleVideoMute(muteBtn.closest('.card'));
        return;
      }

      /* Audio loop toggle */
      var loopBtn = target.closest('.media-loop-btn');
      if (loopBtn) {
        e.stopPropagation();
        toggleAudioLoop(loopBtn.closest('.card'));
        return;
      }

      /* Video scrub track */
      var track = target.closest('.scrub-bar');
      if (track) {
        e.stopPropagation();
        seekVideo(track.closest('.card'), e, track);
        return;
      }

      /* Card body — select, bring to front, maybe drag */
      var cardEl = target.closest('.card');
      if (!cardEl) return; /* empty canvas — canvas.js handles pan/deselect */

      var card = cards[cardEl.dataset.cardId];
      if (!card) return;

      e.stopPropagation();

      /* Ctrl/Cmd-click toggles this card in or out of the multi-selection
         instead of collapsing to just this one — the only way to build a
         group of specific cards (Select All is the other, all-or-nothing
         path into multiSelectedIds). Never starts a drag on its own, so
         toggling doesn't also yank the card under the cursor. */
      if (e.ctrlKey || e.metaKey) {
        toggleCardInSelection(card.id);
        return;
      }

      /* A plain click on a card that's already part of the current
         multi-selection keeps the whole group selected (so it can be
         dragged together); a plain click on any card outside that group
         collapses back down to just this one, same as before. */
      if (multiSelectedIds.length > 1 && multiSelectedIds.indexOf(card.id) !== -1) {
        selectedId = card.id;
      } else if (card.groupId && getGroupMembers(card.groupId).length > 1) {
        /* Persistent grouping (Ctrl+G) — clicking any member selects the
           whole group, same as clicking one shape in an Illustrator/
           Figma group. */
        setMultiSelection(getGroupMembers(card.groupId));
        selectedId = card.id;
      } else {
        selectCard(card.id);
      }
      bringToFront(card.id);

      /* Let textareas/inputs/buttons receive focus normally — no drag.
         Real bug found via live user audit: Text cards have no card-bar
         footer (buildCardBar is deliberately skipped for type 'text',
         to keep the bare-floating-label look this type is meant for),
         so their <textarea> covers 100% of the card with nothing left
         outside it to grab — every single click anywhere on a text
         card hit this early-return and NEVER started a drag. Note/URL
         cards don't have this problem because their footer/other chrome
         sits outside their own input, giving a real drag-safe area.
         A readonly textarea/input is being used purely as a styled
         display surface (see buildTextCard's own readonly-until-
         double-click toggle below) — it should behave like any other
         non-interactive card surface and still start a drag. */
      if ((target.tagName === 'TEXTAREA' && !target.readOnly) ||
          (target.tagName === 'INPUT' && !target.readOnly) ||
          target.tagName === 'BUTTON') {
        return;
      }
      /* Rich text: while the text is being edited (the editable body has focus) a drag over it selects words, it does not move the
         card. Issue 49. Before the text is focused a drag still moves the card, and a double-click starts editing. */
      var ae = document.activeElement;
      if (target.isContentEditable && ae && ae.isContentEditable && ae.contains(target)) {
        return;
      }

      if (card.pinned) return;

      startDrag(card, cardEl, e);
    });

    /* ── click: GIF pause/resume toggle (image itself, or the card-bar
       toggle button added in Phase 2) ── */
    world.addEventListener('click', function(e) {
      var isImg = e.target.tagName === 'IMG';
      var toggleBtn = e.target.closest('.gif-toggle-btn');
      if (!isImg && !toggleBtn) return;
      var cardEl = e.target.closest('.card-gif');
      if (!cardEl) return;
      var card = cards[cardEl.dataset.cardId];
      if (!card) return;
      /* Audit fix: the GIF img is the only media element built WITHOUT
         pointer-events:none (buildGifCard sets cursor:pointer on it
         specifically for this click-to-pause feature), so mousedown on
         it starts a drag same as anywhere else on the card, and mouseup
         fires this click too — toggling pause on every single drag of a
         GIF card. Every other click handler descended from a drag
         already checks this same dataset flag (see startDrag/
         justDragged); this one just never did. */
      if (cardEl.dataset.justDragged) { delete cardEl.dataset.justDragged; return; }
      var img = cardEl.querySelector('img');
      if (!img) return;
      if (toggleBtn) e.stopPropagation();
      toggleGifPause(img, card);
    });

    /* ── right-click: card context menu ── */
    world.addEventListener('contextmenu', function(e) {
      if (typeof KanvazApp !== 'undefined' && ((KanvazApp.isPresentationModeActive && KanvazApp.isPresentationModeActive()) || (KanvazApp.isMoodLockActive && KanvazApp.isMoodLockActive()))) return;
      var cardEl = e.target.closest('.card');
      if (!cardEl) return;
      var card = cards[cardEl.dataset.cardId];
      if (!card) return;
      e.preventDefault();
      e.stopPropagation();
      /* Same preserve-the-group/multi-selection logic as the plain-click
         handler above, right-clicking a card that's already part of an
         active multi-selection or persistent group must not collapse it
         first, or the context menu's "Group" item (which needs 2+
         selected) could never show after a real multi-select. */
      if (multiSelectedIds.length > 1 && multiSelectedIds.indexOf(card.id) !== -1) {
        selectedId = card.id;
      } else if (card.groupId && getGroupMembers(card.groupId).length > 1) {
        setMultiSelection(getGroupMembers(card.groupId));
        selectedId = card.id;
      } else {
        selectCard(card.id);
      }
      KanvazUI.showCardContextMenu(e.clientX, e.clientY, card);
    });
  }

  /* ── Drag (move) ── */

  function startDrag(card, el, e) {
    var startX = e.clientX;
    var startY = e.clientY;
    var origX  = card.x;
    var origY  = card.y;
    var scale  = KanvazCanvas.getScale();
    var moved  = false;

    /* Group drag: dragging any member of an active multi-selection moves
       every member by the same delta instead of just the one under the
       cursor — otherwise Ctrl-click multi-select could build a group but
       never actually rearrange it together. Alignment-snap and grid-snap
       stay single-card-only (groupOrigins is null otherwise): snapping
       each member independently mid-group-move would distort the
       group's relative spacing rather than preserve it. */
    var groupOrigins = null;
    /* A frame takes along every other card that sits fully inside it. */
    if (card.frame && !(multiSelectedIds.length > 1 && multiSelectedIds.indexOf(card.id) !== -1)) {
      groupOrigins = {};
      groupOrigins[card.id] = { x: card.x, y: card.y };
      for (var fid in cards) {
        var fc = cards[fid];
        if (!fc || fc.id === card.id || fc.pinned) continue;
        if (fc.x >= card.x && fc.y >= card.y && fc.x + fc.w <= card.x + card.w && fc.y + fc.h <= card.y + card.h) {
          groupOrigins[fid] = { x: fc.x, y: fc.y };
        }
      }
    }
    if (!groupOrigins && multiSelectedIds.length > 1 && multiSelectedIds.indexOf(card.id) !== -1) {
      groupOrigins = {};
      for (var gi = 0; gi < multiSelectedIds.length; gi++) {
        var gid = multiSelectedIds[gi];
        var gcard = cards[gid];
        if (gcard) groupOrigins[gid] = { x: gcard.x, y: gcard.y };
      }
    }

    function onMove(ev) {
      var dx = (ev.clientX - startX) / scale;
      var dy = (ev.clientY - startY) / scale;
      if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      moved = true;
      /* BUG fix: the browser still fires a native 'click' on the original
         mousedown target once the mouse comes back up over it — dragging
         doesn't suppress click the way it does on touch. For plain cards
         that's harmless, but the color card's swatch/label/copy-button
         have their own click handlers (open color picker, cycle format,
         copy hex) that would otherwise fire immediately after every drag,
         making the card feel like it snaps back / "won't move". Flag the
         element so those handlers can recognize and skip that one click. */
      el.dataset.justDragged = '1';

      if (groupOrigins) {
        for (var id in groupOrigins) {
          var gcard = cards[id];
          var gel = document.getElementById(id);
          if (!gcard || !gel) continue;
          gcard.x = groupOrigins[id].x + dx;
          gcard.y = groupOrigins[id].y + dy;
          gel.style.left = gcard.x + 'px';
          gel.style.top  = gcard.y + 'px';
        }
        return;
      }

      var nx = snapToGrid(origX + dx);
      var ny = snapToGrid(origY + dy);

      /* v5.2.0 — snap-to-other-cards alignment guides. Deliberately only
         active when grid-snap is off: both are "where should this card's
         position round to" answers, and letting them compete card-by-card
         would make drags feel unpredictable rather than helpful. */
      var gridSettings = (typeof KanvazUI_Extended !== 'undefined') ? KanvazUI_Extended.getSettings() : null;
      if (!gridSettings || !gridSettings.gridSnapEnabled) {
        var snap = findAlignmentSnap(card.id, nx, ny, card.w, card.h);
        if (snap.x !== null) { nx = snap.x; showAlignGuideV(snap.guideX); }
        else if (alignGuideV) alignGuideV.style.display = 'none';
        if (snap.y !== null) { ny = snap.y; showAlignGuideH(snap.guideY); }
        else if (alignGuideH) alignGuideH.style.display = 'none';
      } else {
        hideAlignGuides();
      }

      card.x = nx;
      card.y = ny;
      el.style.left = card.x + 'px';
      el.style.top  = card.y + 'px';
    }

    function onUp() {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      hideAlignGuides();
      if (moved) {
        /* Card drop (locked animation): the card settles instead of stopping dead. */
        var dropEl = document.getElementById(card.id);
        if (dropEl) { dropEl.classList.remove('kz-dropped'); void dropEl.offsetWidth; dropEl.classList.add('kz-dropped'); setTimeout(function() { dropEl.classList.remove('kz-dropped'); }, 380); }
        KanvazApp.markDirty();
        KanvazHistory.push();
        if (groupOrigins) {
          for (var id in groupOrigins) {
            var gcard = cards[id];
            if (gcard) emitCardEvent('cardUpdate', gcard);
          }
        } else {
          emitCardEvent('cardUpdate', card);
        }
      }
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  /* ── Alignment guides (v5.2.0) ──
     Snaps a dragged card's left/center/right (and top/center/bottom) to
     any other card's matching edge within ALIGN_THRESHOLD world-units,
     with a thin guide line spanning the board at the aligned coordinate
     — same idea as Figma/Illustrator smart guides, scoped to one axis
     match at a time (the single closest candidate per axis, not every
     card that happens to be within range). */
  var ALIGN_THRESHOLD = 6;
  var alignGuideV = null;
  var alignGuideH = null;

  function ensureAlignGuides() {
    if (!alignGuideV) {
      alignGuideV = document.createElement('div');
      alignGuideV.className = 'align-guide align-guide-v';
      world.appendChild(alignGuideV);
    }
    if (!alignGuideH) {
      alignGuideH = document.createElement('div');
      alignGuideH.className = 'align-guide align-guide-h';
      world.appendChild(alignGuideH);
    }
  }

  function showAlignGuideV(x) {
    ensureAlignGuides();
    alignGuideV.style.left = x + 'px';
    alignGuideV.style.display = '';
  }

  function showAlignGuideH(y) {
    ensureAlignGuides();
    alignGuideH.style.top = y + 'px';
    alignGuideH.style.display = '';
  }

  function hideAlignGuides() {
    if (alignGuideV) alignGuideV.style.display = 'none';
    if (alignGuideH) alignGuideH.style.display = 'none';
  }

  function findAlignmentSnap(excludeId, x, y, w, h) {
    var candidatesX = [x, x + w / 2, x + w];
    var candidatesY = [y, y + h / 2, y + h];
    var bestXDelta = ALIGN_THRESHOLD, bestX = null, bestXGuide = null;
    var bestYDelta = ALIGN_THRESHOLD, bestY = null, bestYGuide = null;

    for (var id in cards) {
      if (id === excludeId) continue;
      var c = cards[id];
      var edgesX = [c.x, c.x + c.w / 2, c.x + c.w];
      var edgesY = [c.y, c.y + c.h / 2, c.y + c.h];
      var i, j, d;
      for (i = 0; i < candidatesX.length; i++) {
        for (j = 0; j < edgesX.length; j++) {
          d = Math.abs(candidatesX[i] - edgesX[j]);
          if (d < bestXDelta) {
            bestXDelta = d;
            bestX = x + (edgesX[j] - candidatesX[i]);
            bestXGuide = edgesX[j];
          }
        }
      }
      for (i = 0; i < candidatesY.length; i++) {
        for (j = 0; j < edgesY.length; j++) {
          d = Math.abs(candidatesY[i] - edgesY[j]);
          if (d < bestYDelta) {
            bestYDelta = d;
            bestY = y + (edgesY[j] - candidatesY[i]);
            bestYGuide = edgesY[j];
          }
        }
      }
    }
    return { x: bestX, guideX: bestXGuide, y: bestY, guideY: bestYGuide };
  }

  /* ── Resize ── */

  function snapToGrid(val) {
    if (typeof KanvazUI_Extended === 'undefined') return val;
    var s = KanvazUI_Extended.getSettings();
    if (!s || !s.gridSnapEnabled) return val;
    /* World-space grid spacing is scale-independent — the grid's
       on-screen size changes with zoom, but its logical spacing in
       world units (24 minor / 120 major) never does. */
    var increment = s.gridSnapIncrement === 'major' ? 120 : 24;
    return Math.round(val / increment) * increment;
  }

  /* ── Rotation (9.9.2, issue 38) ──
     card.rot is degrees, 0 to 359.9, turned about the centre of the card. It is drawn with the CSS rotate
     property so it never fights the card's own transform. Boards saved before this have no rot and read as 0;
     an older Kanvaz ignores the field and shows the card unrotated. */
  function normAngle(a) { a = ((Number(a) % 360) + 360) % 360; return Math.round(a * 10) / 10; }
  function applyRot(el, card) {
    if (!el) return;
    el.style.rotate = card.rot ? card.rot + 'deg' : '';
  }
  function rotPoint(x, y, deg) {
    var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return { x: x * c - y * s, y: x * s + y * c };
  }

  function startRotate(card, el, e) {
    var rect = el.getBoundingClientRect();
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    var a0 = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI, r0 = card.rot || 0;
    el.classList.add('rotating');
    document.body.classList.add('kz-rotating');
    function onMove(ev) {
      var a = r0 + (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI - a0);
      if (ev.shiftKey) a = Math.round(a / 15) * 15;
      card.rot = normAngle(a);
      applyRot(el, card);
      var box = document.querySelector('.prop-rot-input');
      if (box && document.activeElement !== box) box.value = card.rot;
    }
    function onUp() {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      el.classList.remove('rotating');
      document.body.classList.remove('kz-rotating');
      KanvazApp.markDirty();
      KanvazHistory.push();
      emitCardEvent('cardUpdate', card);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  function startResize(card, el, dir, e) {
    var startX  = e.clientX;
    var startY  = e.clientY;
    var startW  = card.w;
    var startH  = card.h;
    var startCX = card.x;
    var startCY = card.y;
    var scale   = KanvazCanvas.getScale();
    /* v7.x — Shift now LOCKS proportions instead of freeing them, matching
       every other design tool (Figma, Photoshop, Illustrator all resize
       freely by default and use Shift to constrain aspect ratio). This is
       a deliberate, disclosed behavior flip from the previous default
       (aspect-locked without Shift, free while holding it) — the old
       default was backwards from user expectation coming from any other
       design tool, flagged directly by user feedback.

       Bug fix: aspectLock used to be read ONCE here from the initial
       mousedown event and never rechecked — pressing Shift only AFTER
       the drag had already started (the natural "start resizing freely,
       then hold Shift once you want to lock it" workflow, and the only
       way most people actually use this) did nothing, reported as
       "shift while resize doesn't work at all." Read live from each
       mousemove event's own modifier state inside onMove instead, so
       toggling Shift up/down mid-drag engages/disengages the lock in
       real time, same as every other design tool. */
    var aspectRatio = startW / startH;
    var startRot = card.rot || 0;

    /* Issue 25 — an imported image looked cropped the moment its card
       was resized: the picture is drawn with object-fit:cover, so
       moving the frame cut it off. An image or GIF card in Cover fit
       now keeps the PICTURE's own proportions when resized by any
       handle, so the picture scales instead of being cropped, and Shift
       resizes the frame freely (the old default, and the crop-like
       action). A card in Fit (object-fit:contain, right-click → Fit)
       cannot crop anything, so it keeps the normal free-resize /
       Shift-locks behavior. 0 means "no picture yet" (still loading,
       or failed), which falls back to the normal behavior rather than
       guessing an aspect from nothing. */
    var mediaAspect = 0;
    if (card.type === 'image' || card.type === 'gif') {
      if (card.objectFit !== 'contain') {
        var mediaEl = el.querySelector('img');
        if (mediaEl && mediaEl.naturalWidth && mediaEl.naturalHeight) {
          /* Issue 26: a cropped card scales by the CROPPED region's
             proportions, not the whole picture's. */
          var shownSize = KanvazCropUtils.croppedSize(mediaEl.naturalWidth, mediaEl.naturalHeight, card.crop);
          mediaAspect = shownSize.w / shownSize.h;
        }
      }
    }
    if (mediaAspect) aspectRatio = mediaAspect;

    /* Audit fix: handle visibility used to be pure CSS :hover, so
       dragging a handle away from the card mid-resize made every
       handle (including the one still being dragged) fade out —
       :hover only tracks the live pointer position, which constantly
       leaves the card/handle area during a real drag. `.resizing` pins
       full opacity on all of them for the drag's duration; `.active`
       on the one actually being dragged makes it visibly grow, per
       explicit request, so it's obvious which handle is live. */
    el.classList.add('resizing');
    e.target.classList.add('active');

    function onMove(ev) {
      var dx = (ev.clientX - startX) / scale;
      var dy = (ev.clientY - startY) / scale;
      if (startRot) { var ld = rotPoint(dx, dy, -startRot); dx = ld.x; dy = ld.y; }   /* the drag, in the card's own turned axes */
      var newW = startW;
      var newH = startH;

      if (dir === 'br' || dir === 'mr' || dir === 'tr') newW = startW + dx;
      if (dir === 'bl' || dir === 'ml' || dir === 'tl') newW = startW - dx;
      if (dir === 'br' || dir === 'bc' || dir === 'bl') newH = startH + dy;
      if (dir === 'tr' || dir === 'tc' || dir === 'tl') newH = startH - dy;

      var isCorner = (dir === 'br' || dir === 'tr' || dir === 'bl' || dir === 'tl');
      /* Bug fix (v7.x, found while re-verifying resize after the Shift-
         semantics flip): these two conditions used to be checked
         separately, with the type exclusion (note/audio/url/file/text
         never aspect-lock, since they have no meaningful "natural"
         ratio) only applied to the FIRST block. The second block re-
         derived newH from newW under the bare `aspectLock && isCorner`
         condition with no type check at all — so a note/text/etc. card
         got its corner-drag aspect-locked anyway regardless of the
         exclusion the first block existed to enforce. Computed once
         here so both branches below agree on whether this card/corner
         combination actually locks. */
      var freeResizeType = card.type === 'note' || card.type === 'audio' || card.type === 'url' || card.type === 'file' || card.type === 'text';
      /* mediaAspect wins over the row above: on an image/GIF card in
         Cover fit, any handle scales the picture and Shift frees the
         frame, the reverse of every other type — see the mediaAspect
         comment above. */
      var lockThisResize = mediaAspect
        ? !ev.shiftKey
        : (ev.shiftKey && isCorner && !freeResizeType);

      if (lockThisResize) {
        /* Top/bottom handles drive the height and derive the width;
           every other handle drives the width and derives the height.
           A corner follows whichever axis the pointer moved more,
           measured as a fraction of the card's starting size, with
           raw pixels a tall drag on a wide picture would barely move
           it, since the width is what would have been derived. */
        var drivesHeight = (dir === 'tc' || dir === 'bc');
        if (isCorner) {
          drivesHeight = (Math.abs(dy) / startH) > (Math.abs(dx) / startW);
        }
        if (drivesHeight) {
          newH = snapToGrid(newH);
          var minHForLock = Math.max(CARD_MIN_H, CARD_MIN_W / aspectRatio);
          newH = Math.max(minHForLock, newH);
          newW = newH * aspectRatio;
        } else {
          newW = snapToGrid(newW);
          var minWForLock = Math.max(CARD_MIN_W, CARD_MIN_H * aspectRatio);
          newW = Math.max(minWForLock, newW);
          newH = newW / aspectRatio;
        }
      } else {
        newW = snapToGrid(newW);
        newH = snapToGrid(newH);
        newW = Math.max(CARD_MIN_W, newW);
        newH = Math.max(CARD_MIN_H, newH);
      }

      /* Audit fix: position must be derived from the FIXED opposite
         edge using the FINAL clamped/snapped size, not from the raw
         pointer delta. This used to set newX = startCX + dx
         unconditionally — once newW pinned at CARD_MIN_W (dragged past
         the card's own right edge), newX kept tracking the cursor
         anyway, so the card detached from its anchor and followed the
         mouse indefinitely. Anchoring to the true opposite edge (right
         edge for left-handles, bottom edge for top-handles) keeps the
         un-dragged edge genuinely stationary, which also fixes aspect-
         lock's corner anchor drift, previously newY for a tl/tr corner
         came from the raw dy even though newH had already been
         re-derived from the snapped width, so the "fixed" corner wasn't
         actually fixed. */
      var newX = startCX;
      var newY = startCY;
      if (startRot) {
        /* A turned card: the edge or corner opposite the handle stays where it is on the board. Work out where
           that point is, then put the new box's own opposite point back on it. */
        var sxh = (dir === 'br' || dir === 'mr' || dir === 'tr') ? 1 : (dir === 'bl' || dir === 'ml' || dir === 'tl') ? -1 : 0;
        var syh = (dir === 'br' || dir === 'bc' || dir === 'bl') ? 1 : (dir === 'tr' || dir === 'tc' || dir === 'tl') ? -1 : 0;
        var c0x = startCX + startW / 2, c0y = startCY + startH / 2;
        var fixed = rotPoint(-sxh * startW / 2, -syh * startH / 2, startRot);
        var fwx = c0x + fixed.x, fwy = c0y + fixed.y;
        var nf = rotPoint(-sxh * newW / 2, -syh * newH / 2, startRot);
        newX = Math.round(fwx - nf.x - newW / 2);
        newY = Math.round(fwy - nf.y - newH / 2);
      } else {
        if (dir === 'bl' || dir === 'ml' || dir === 'tl') newX = startCX + startW - newW;
        if (dir === 'tr' || dir === 'tc' || dir === 'tl') newY = startCY + startH - newH;
        newX = snapToGrid(newX);
        newY = snapToGrid(newY);
      }

      card.w = newW;
      card.h = newH;
      card.x = newX;
      card.y = newY;

      el.style.width  = newW + 'px';
      el.style.height = newH + 'px';
      el.style.left   = newX + 'px';
      el.style.top    = newY + 'px';
    }

    function onUp() {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      el.classList.remove('resizing');
      e.target.classList.remove('active');
      if (typeof KanvazAnnotate !== 'undefined') {
        KanvazAnnotate.resize(card.id, Math.round(card.w), Math.round(card.h));
      }
      rememberedSizes[card.type] = { w: card.w, h: card.h };
      KanvazApp.markDirty();
      KanvazHistory.push();
      emitCardEvent('cardUpdate', card);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  /* ── Video controls (delegated) ── */

  /* v7.x — redrawn to match the 16x16 stroke-icon grid the rest of the
     media controls (MUTE_ICON/LOOP_ICON/COPY_ICON below) already use.
     The previous PLAY/PAUSE/frame-step/onion-skin icons sat on a mix of
     10x10 and 14x14 viewBoxes with no shared margin convention, so they
     rendered at visibly different apparent sizes/weights next to icons
     from the same toolbar, the exact "needs really better controls"
     inconsistency flagged in user feedback. Play/pause stay solid fills
     (the universal media-player convention, unlike the stroke-outline
     style everything else here uses) but now share the same 16x16 grid
     and optical sizing as their neighbors. */
  /* v7.x — icon set switched to Feather Icons (MIT license,
     https://github.com/feathericons/feather) paths, verbatim, at
     Feather's native 24x24 viewBox/stroke-width. Play/pause keep a
     solid currentColor fill instead of Feather's default outline , 
     legible-at-14px matters more than perfect consistency for exactly
     these two, and solid play/pause is the near-universal convention
     (YouTube, Spotify, every OS media control) even in otherwise
     outline-icon apps. */
  var PLAY_ICON  = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="5 3 19 12 5 21 5 3"/></svg>';
  var PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
  var MUTE_ICON  = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
  var MUTED_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  /* v6.x — ArtDeck-inspired frame analysis tools, redrawn v7.x for the
     same 16x16 grid unification as above. */
  var FRAME_BACK_ICON    = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/></svg>';
  var FRAME_FORWARD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>';
  /* No direct Feather equivalent for "onion skin" (ghost the previous
     frame), "layers" is the closest existing Feather icon to the same
     underlying idea (stacked/overlaid frames). */
  var ONION_SKIN_ICON     = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>';
  var LOOP_ICON  = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8a6 6 0 0 1 10.5-4"/><path d="M14 8a6 6 0 0 1-10.5 4"/><path d="M12 1.2v3.5H8.5"/><path d="M4 14.8v-3.5H7.5"/></svg>';
  /* v8.x polish item — video/audio "expand" affordance, flagged as
     missing since v7.0.0's own control-polish pass and never built.
     Feather Icons' "maximize" glyph, same convention as every other
     icon here. */
  var EXPAND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
  var COPY_ICON  = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5"/><path d="M10.5 5.5V3.5A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h2"/></svg>';

  /* Color format helpers (hex ↔ rgb ↔ hsl) moved to
     cards-color-utils.js (v9.7.0) — pure functions, called below as
     KanvazCardsColorUtils.X. */

  function toggleVideoPlay(cardEl) {
    if (!cardEl) return;
    var vid = cardEl.querySelector('video, audio');
    var btn = cardEl.querySelector('.media-play-btn');
    if (!vid || !btn) return;
    if (vid.paused) {
      /* Bug fix: play() returns a Promise that rejects with a benign
         AbortError/"interrupted by a call to pause()" (or "...by end of
         playback") whenever playback is stopped again, by another
         click, the card being deselected/removed, or the clip simply
         ending — before the browser finishes actually starting it. A
         bare, unhandled vid.play() turned that into an unhandled
         promise rejection, which errors.js's global handler then
         surfaced as a scary E999 toast for something that isn't a real
         error at all. Every other genuine rejection still logs. */
      var playResult = vid.play();
      if (playResult && playResult.catch) {
        playResult.catch(function(e) {
          if (e && e.name !== 'AbortError') console.warn('[Kanvaz] media play() failed:', e.message);
        });
      }
      btn.innerHTML = PAUSE_ICON;
    } else {
      vid.pause();
      btn.innerHTML = PLAY_ICON;
    }
  }

  function toggleVideoMute(cardEl) {
    if (!cardEl) return;
    var vid = cardEl.querySelector('video, audio');
    var btn = cardEl.querySelector('.media-mute-btn');
    if (!vid || !btn) return;
    vid.muted = !vid.muted;
    btn.innerHTML = vid.muted ? MUTED_ICON : MUTE_ICON;
    btn.style.color = vid.muted ? 'var(--color-text-3)' : 'var(--color-accent)';
    /* Persist — same pattern as toggleAudioLoop just below. Without
       this the mute state only ever lived on the live <video>/<audio>
       element and reverted to the type's hardcoded default every reload. */
    var card = cards[cardEl.dataset.cardId];
    if (card) {
      card.muted = vid.muted;
      KanvazApp.markDirty();
      refreshPropertiesIfOpen(card);
    }
  }

  /* ── Volume slider (v7.x) ──
     A real per-card volume LEVEL, not just the binary mute toggle that
     existed before, feedback specifically asked for "better controls,"
     and a mute-only toggle with no way to set how loud something plays
     is a real gap next to any other media player. Not delegated through
     world's central mousedown handler the way the buttons above are , 
     a native <input type="range"> needs its own direct 'input' listener
     to track a drag, and its own mousedown stopPropagation so dragging
     the thumb doesn't start moving the card underneath it (the same
     concern buildResizeHandles' handles already had to solve). */
  function buildVolumeSlider(mediaEl, card) {
    var slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'media-volume-slider';
    slider.min = 0;
    slider.max = 1;
    slider.step = 0.05;
    var initialVolume = (card.volume !== undefined && card.volume !== null) ? card.volume : 1;
    slider.value = initialVolume;
    mediaEl.volume = initialVolume;
    slider.title = 'Volume';
    slider.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    slider.addEventListener('click', function(e) { e.stopPropagation(); });
    slider.addEventListener('input', function() {
      var v = parseFloat(slider.value);
      mediaEl.volume = v;
      card.volume = v;
      /* Dragging the slider above 0 while muted is a clearer "I want
         sound now" signal than making the user find the mute button
         too — matches how every native OS/browser volume slider
         already behaves. DOM lookup deliberately scoped inside this
         branch, 'input' fires on every tick of a drag, and the common
         case (already unmuted) has no reason to touch the DOM at all. */
      if (v > 0 && mediaEl.muted) {
        mediaEl.muted = false;
        card.muted = false;
        var cardEl = document.getElementById(card.id);
        var muteBtn = cardEl ? cardEl.querySelector('.media-mute-btn') : null;
        if (muteBtn) {
          muteBtn.innerHTML = MUTE_ICON;
          muteBtn.style.color = 'var(--color-accent)';
        }
      }
      KanvazApp.markDirty();
    });
    return slider;
  }

  function toggleAudioLoop(cardEl) {
    if (!cardEl) return;
    var aud = cardEl.querySelector('audio');
    var btn = cardEl.querySelector('.media-loop-btn');
    if (!aud || !btn) return;
    aud.loop = !aud.loop;
    btn.classList.toggle('active', aud.loop);
    var card = cards[cardEl.dataset.cardId];
    if (card) {
      card.audioLoop = aud.loop;
      KanvazApp.markDirty();
      refreshPropertiesIfOpen(card);
    }
  }

  function seekVideo(cardEl, e, track) {
    if (!cardEl) return;
    var vid = cardEl.querySelector('video, audio');
    if (!vid || !vid.duration) return;

    function doSeek(evt) {
      var rect = track.getBoundingClientRect();
      var pct = (evt.clientX - rect.left) / rect.width;
      vid.currentTime = Math.max(0, Math.min(1, pct)) * vid.duration;
    }

    doSeek(e);

    /* Draggable scrub thumb — keep seeking while the mouse is held down
       and moved, not just on the initial click. */
    function onMove(evt) { doSeek(evt); }
    function onUp() {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  /* ── GIF pause/resume (delegated) ── */

  function toggleGifPause(img, card) {
    var cardEl = img.closest('.card');
    var overlay = cardEl ? cardEl.querySelector('.gif-pause-overlay') : null;
    var toggleBtn = cardEl ? cardEl.querySelector('.gif-toggle-btn') : null;

    if (img._paused) {
      img.src = img._origSrc;
      img._paused = false;
      if (overlay) overlay.classList.remove('visible');
      if (toggleBtn) toggleBtn.innerHTML = PAUSE_ICON;
    } else {
      var elapsed = img._t0 ? performance.now() - img._t0 : 0;
      img._paused = true;
      if (overlay) overlay.classList.add('visible');
      if (toggleBtn) toggleBtn.innerHTML = PLAY_ICON;
      freezeGif(img, card, elapsed);
    }
  }

  /* Pause a GIF on the frame it is showing (issue 57). Drawing an animated image to a canvas always gives its first frame, so the old
     pause jumped back to the start. Instead the frames are decoded, the frame that belongs to the time since the GIF began playing is
     picked, and that one is drawn. Where the browser cannot decode frames the old behaviour is the fallback. */
  function freezeGif(img, card, elapsed) {
    function put(source) {
      var cvs = document.createElement('canvas');
      cvs.width  = img.naturalWidth  || card.w;
      cvs.height = img.naturalHeight || card.h;
      cvs.getContext('2d').drawImage(source, 0, 0);
      if (img._paused) img.src = cvs.toDataURL('image/png');
    }
    if (typeof ImageDecoder === 'undefined' || typeof fetch === 'undefined' || !img._origSrc) { put(img); return; }
    var dec = null, durs = null;
    fetch(img._origSrc).then(function(r) { return r.arrayBuffer(); }).then(function(buf) {
      dec = new ImageDecoder({ data: buf, type: 'image/gif' });
      return dec.tracks.ready;
    }).then(function() {
      var n = Math.min(dec.tracks.selectedTrack.frameCount, 600);
      durs = []; var chain = Promise.resolve();
      for (var i = 0; i < n; i++) (function(k) {
        chain = chain.then(function() { return dec.decode({ frameIndex: k }); }).then(function(res) {
          var d = res.image.duration; res.image.close();
          durs.push(d && d >= 20000 ? d : 100000);
        });
      })(i);
      return chain;
    }).then(function() {
      var total = 0, i;
      for (i = 0; i < durs.length; i++) total += durs[i];
      var t = (elapsed * 1000) % total, idx = 0, acc = 0;
      for (i = 0; i < durs.length; i++) { acc += durs[i]; if (t < acc) { idx = i; break; } }
      return dec.decode({ frameIndex: idx });
    }).then(function(res) {
      put(res.image); res.image.close(); dec.close();
    })['catch'](function() { put(img); });
  }

  /* Issue 61: is this mouse event the camera gesture the person set (pan, zoom) in Settings? Cards leave such an event to canvas.js. */
  function isMouseNav(e, which) {
    if (typeof KanvazCanvas === 'undefined' || !KanvazCanvas.mouseMatches) return !!e.altKey && (!which || which === 'pan');
    if (which && which !== 'pan') return KanvazCanvas.mouseMatches(e, which);
    return KanvazCanvas.isPanGesture(e) || KanvazCanvas.mouseMatches(e, 'pan');
  }

  /* ── ID generator ── */

  function nextId() {
    cardCount++;
    return 'card-' + Date.now() + '-' + cardCount;
  }

  /* ── Plugin event hooks (4.3.0) ──
     cardCreate/cardUpdate/cardDelete fire at the exact points that
     already trigger an undo-history push in THIS file — the same
     "this is a real, committed change" boundary the app already relies
     on for undo, reused rather than inventing a second, possibly
     inconsistent notion of what counts as a change. Covers every
     creation/deletion path (all six create*Card functions plus
     duplicateCardCore, and removeCardCore/finishDelete respectively)
     and cards.js's own field/geometry mutations (drag, resize, flip,
     pin, resize-to-natural, nudge, z-order, relink, object-fit, speed,
     and note/url/color content commits).
     Deliberately NOT wired into annotate.js, map-view.js, inspector.js,
     or properties.js's own KanvazHistory.push() call sites yet, those
     modules own their own state outside the canonical card object this
     event carries, and covering them is real follow-up work, not
     something forgotten. selectionChange fires from selectCard/
     selectAll/deselectAll/setMultiSelection below. */
  function emitCardEvent(type, card) {
    /* Bug fix: catches every existing (and future) 'cardUpdate' call
       site in one place, see refreshPropertiesIfOpen()'s own comment
       below for the actual bug this closes (Properties panel going
       stale while open, e.g. the loop toggle). Systematic instead of
       patching each individual on-canvas control one at a time.

       Real bug caught live while testing this: passing THIS card
       through, not refreshing unconditionally, a note card's own
       text-editing <textarea> fires 'cardUpdate' on every blur (even
       with no real change), and blurring it is a completely ordinary
       side effect of focusing ANY other input on screen, including
       the Properties panel's own "+Add property" key/value fields. An
       unconditional refresh here meant clicking "+Add property" for
       card B, while some unrelated note card A's textarea happened to
       still hold focus, immediately blurred A, fired 'cardUpdate' for
       A, and wiped the whole panel (including the just-opened,
       not-yet-saved form), the exact "edited B, it landed on A"
       report. Only ever refresh for the card Properties is actually
       showing. */
    if (type === 'cardUpdate') refreshPropertiesIfOpen(card);
    refreshLayersIfOpen();
    if (typeof KanvazPluginAPI === 'undefined' || !KanvazPluginAPI._emit) return;
    KanvazPluginAPI._emit(type, card);
  }

  /* Bug fix: "when i'm in properties tab and i click any card it shows
     nothing but when i open tab again then it does" + "loop on/off is
     not in sync with the card", the Properties panel only ever
     re-rendered when its OWN section was (re)opened; nothing told it
     to refresh when the selection changed, or when a card was mutated
     from its own on-canvas controls (the loop/mute toggle icons on an
     audio/video card) while Properties happened to already be open and
     showing that same card. renderInto() itself already re-reads the
     live selection every time it runs (a prior fix) — the missing
     piece was ever calling it again after the panel's first render.

     forCard (optional): when the caller knows which specific card
     changed (every emitCardEvent('cardUpdate', card) site does), skip
     the refresh entirely unless that card is the one actually selected
     — Properties always shows the live selection, so a refresh
     triggered by any OTHER card is not just wasted work, it actively
     wipes whatever the user is doing in the panel right now. Callers
     with no specific card in mind (the plain selection-change path)
     omit it and always refresh, since a selection change legitimately
     means "show whatever's selected now" unconditionally. Also skips
     while the "+Add property" mini-form is open, even a refresh for
     the RIGHT card would otherwise discard an in-progress, unsaved
     key/value the user hasn't clicked Add on yet. */
  function refreshPropertiesIfOpen(forCard) {
    /* Live-confirmed bug fix: gates on isSectionVisible() now, not
       isOpen(), isOpen() requires KanvazProperties' own internal
       activeId to already be set, which never happens if the panel
       became visible any way OTHER than properties.js's own open()
       (clicking the Properties rail icon directly, or the side panel
       restoring "properties" as its persisted last-open section on
       boot). In that state isOpen() stayed false forever, so this
       function silently never refreshed the panel on selection change
       — confirmed live via screenshot: a card selected with visible
       handles, Properties tab open, panel still showing "Select a
       card...". See properties.js's isSectionVisible() for the full
       writeup. */
    if (typeof KanvazProperties === 'undefined' || !KanvazProperties.isSectionVisible || !KanvazProperties.isSectionVisible() || !KanvazProperties.refresh) return;
    if (forCard && forCard.id !== selectedId) return;
    if (document.querySelector('.prop-add-form')) return;
    KanvazProperties.refresh();
  }

  function emitSelectionChange() {
    refreshPropertiesIfOpen();
    refreshLayersIfOpen();
    if (typeof KanvazPluginAPI === 'undefined' || !KanvazPluginAPI._emit) return;
    KanvazPluginAPI._emit('selectionChange', getSelectedIds());
  }

  /* ── Create from media result ── */

  function createFromMedia(mediaResult, pos) {
    var id = nextId();
    var w = Math.max(CARD_MIN_W, mediaResult.displayW || 300);
    var h = Math.max(CARD_MIN_H, mediaResult.displayH || 200);

    var card = {
      id:       id,
      type:     mediaResult.type,
      dataUrl:  mediaResult.dataUrl,
      name:     mediaResult.name,
      path:     mediaResult.originalPath,
      x:        pos.x,
      y:        pos.y,
      w:        w,
      h:        h,
      z:        ++zCounter,
      pinned:   false,
      opacity:  1.0,
      flipH:    false,
      flipV:    false,
      naturalW: mediaResult.naturalW || w,
      naturalH: mediaResult.naturalH || h,
      annotations: []
    };

    /* v7.x — 3D model preview defaults. modelFormat drives which Three.js
       loader buildModel3DCard() picks; renderMode/bgColor/animationPlaying
       are real per-card display preferences, same "missing → sensible
       default" pattern as objectFit/playbackRate/colorFormat elsewhere
       in this whitelist. */
    if (mediaResult.type === 'model3d') {
      card.modelFormat = mediaResult.modelFormat || null;
      card.renderMode = 'normal';
      card.bgColor = null;
      card.animationPlaying = false;
      card.animationClip = 0;
      /* 9.2.0 — an .obj's companion .mtl, found and embedded as text by
         main.js's model-load handler (findCompanionMtl). Bug caught live:
         this whitelist (same idea as buildFullCardRecord's own, a
         SEPARATE list) didn't copy it from mediaResult either, the field
         reached the renderer in the load result but never made it onto
         the actual card object, so loadModelIntoScene's "if (card.mtlText)"
         check never fired and every OBJ rendered with its default grey
         material regardless of a real, correctly-found .mtl. */
      card.mtlText = mediaResult.mtlText || null;
    }

    cards[id] = card;
    renderCard(card);
    selectCard(id);
    updateEmptyState();
    updateCount();

    if (typeof KanvazHistory !== 'undefined') {
      KanvazHistory.push();
    }
    emitCardEvent('cardCreate', card);

    return card;
  }

  /* ── Create a 3D card from a Kanvaz Link delivery ──
     p is what main.js sends on 'link-deliver' (validated there; the file was
     already read and deleted, so there is no path). Goes through the normal
     createFromMedia() so it is a card like any other, then applies the
     display settings the add-on asked for. Returns the card. */
  function createModelFromLink(p, pos) {
    var card = createFromMedia({
      type: 'model3d', dataUrl: p.dataUrl, name: p.name, originalPath: null,
      modelFormat: p.format, naturalW: 560, naturalH: 440, displayW: 560, displayH: 440
    }, pos);
    if (typeof p.animationClip === 'number' && p.animationClip > 0) card.animationClip = p.animationClip;
    if (p.upAxis === 'y' || p.upAxis === 'z') card.upAxis = p.upAxis;
    if (typeof p.bgColor === 'string') card.bgColor = p.bgColor;
    if (p.cameraPosition && p.cameraTarget) {
      card.cameraPosition = { x: p.cameraPosition.x, y: p.cameraPosition.y, z: p.cameraPosition.z };
      card.cameraTarget = { x: p.cameraTarget.x, y: p.cameraTarget.y, z: p.cameraTarget.z };
    }
    if (typeof KanvazApp !== 'undefined') KanvazApp.markDirty();
    if (typeof KanvazHistory !== 'undefined') KanvazHistory.push();
    return card;
  }

  /* ── Create from dataUrl (clipboard) ── */

  function createFromDataUrl(dataUrl, name, pos) {
    KanvazMedia.loadFromDataUrl(dataUrl, name, function(result, err) {
      if (err || !result) {
        KanvazErrors.handle('MEDIA_LOAD_FAIL', err);
        return;
      }
      createFromMedia(result, pos);
      KanvazUI.toast('Image pasted', 'success');
    });
  }

  /* ── Create note ── */

  function createNote(x, y) {
    var id = nextId();
    var size = sizeFor('note', 240, 160);
    var card = {
      id:       id,
      type:     'note',
      dataUrl:  null,
      name:     'Note',
      path:     null,
      x:        x,
      y:        y,
      w:        size.w,
      h:        size.h,
      z:        ++zCounter,
      pinned:   false,
      text:     '',
      annotations: []
    };

    cards[id] = card;
    renderCard(card);
    selectCard(id);
    updateEmptyState();
    updateCount();

    /* Focus the textarea */
    setTimeout(function() {
      var el = document.getElementById(id);
      if (el) {
        var ta = el.querySelector('.note-body');
        if (ta) ta.focus();
      }
    }, 50);

    if (typeof KanvazHistory !== 'undefined') {
      KanvazHistory.push();
    }
    emitCardEvent('cardCreate', card);

    return card;
  }

  /* ── Create bare text label ──
     Distinct from Note: no surface/border/card-bar chrome at all — a
     floating label for titling/annotating a section of the board
     directly, not a boxed textarea. Resize handles, tag bar, and pin
     indicator still work exactly like every other card type; only the
     name-strip/badge chrome (buildCardBar) is skipped. */
  /* A Frame is a labelled dashed box. It is a text card with frame:true, so it saves, resizes, undoes and
     renames like one, and it sits behind every other card. Dragging a frame also moves the cards that are
     fully inside it (see startDrag). */
  function createFrame(x, y) {
    var id = nextId();
    var card = {
      id:       id,
      type:     'text',
      frame:    true,
      dataUrl:  null,
      name:     'Frame',
      path:     null,
      x:        x,
      y:        y,
      w:        480,
      h:        320,
      z:        0,
      pinned:   false,
      text:     'Frame',
      annotations: []
    };
    cards[id] = card;
    renderCard(card);
    selectCard(id);
    updateEmptyState();
    updateCount();
    if (typeof KanvazHistory !== 'undefined' && KanvazHistory.push) KanvazHistory.push();
    KanvazApp.markDirty();
    return card;
  }

  function createTextCard(x, y, width) {
    var id = nextId();
    var size = sizeFor('text', 220, 80);
    var card = {
      id:       id,
      type:     'text',
      dataUrl:  null,
      name:     'Text',
      path:     null,
      x:        x,
      y:        y,
      w:        (typeof width === 'number' && width >= 60) ? Math.round(width) : size.w,
      h:        size.h,
      z:        ++zCounter,
      pinned:   false,
      text:     '',
      annotations: []
    };

    cards[id] = card;
    renderCard(card);
    selectCard(id);
    updateEmptyState();
    updateCount();

    /* Focus the textarea — a brand-new card should be immediately
       typable, not require the double-click buildTextCard's readonly
       toggle otherwise expects for an already-placed card. */
    setTimeout(function() {
      var el = document.getElementById(id);
      if (el) {
        var rb = el.querySelector('.rich-body');
        var ta = el.querySelector('textarea.text-body');
        if (rb) { rb.contentEditable = 'true'; rb.focus(); }
        else if (ta) { ta.readOnly = false; ta.focus(); }
      }
    }, 50);

    if (typeof KanvazHistory !== 'undefined') {
      KanvazHistory.push();
    }
    emitCardEvent('cardCreate', card);

    return card;
  }

  /* ── Create color swatch ── */

  function createColorCard(x, y, hex) {
    var id = nextId();
    var color = hex || '#9D7FFF';
    var size = sizeFor('color', 160, 160);
    var card = {
      id:       id,
      type:     'color',
      dataUrl:  null,
      name:     color,
      path:     null,
      x:        x,
      y:        y,
      w:        size.w,
      h:        size.h,
      z:        ++zCounter,
      pinned:   false,
      color:    color,
      annotations: []
    };

    cards[id] = card;
    renderCard(card);
    selectCard(id);
    updateEmptyState();
    updateCount();

    /* Open color picker immediately */
    setTimeout(function() {
      var el = document.getElementById(id);
      if (el) {
        var swatch = el.querySelector('.color-swatch');
        if (swatch) swatch.click();
      }
    }, 100);

    if (typeof KanvazHistory !== 'undefined') {
      KanvazHistory.push();
    }
    emitCardEvent('cardCreate', card);

    return card;
  }

  /* ── Create URL reference ── */

  function createUrlCard(x, y) {
    var id = nextId();
    var size = sizeFor('url', 220, 90);
    var card = {
      id:       id,
      type:     'url',
      dataUrl:  null,
      name:     'URL reference',
      path:     null,
      x:        x,
      y:        y,
      w:        size.w,
      h:        size.h,
      z:        ++zCounter,
      pinned:   false,
      url:      '',
      annotations: []
    };

    cards[id] = card;
    renderCard(card);
    selectCard(id);
    updateEmptyState();
    updateCount();

    /* Focus the URL input immediately so typing/pasting a link is the
       very next thing that happens, same "ready to go" feel as a new
       note dropping in with the cursor already active. */
    setTimeout(function() {
      var el = document.getElementById(id);
      var input = el && el.querySelector('.url-input');
      if (input) input.focus();
    }, 50);

    if (typeof KanvazHistory !== 'undefined') {
      KanvazHistory.push();
    }
    emitCardEvent('cardCreate', card);

    return card;
  }

  /* ── Create File reference ──
     Points at a file on disk without embedding it (hasMedia:false in
     reference-types.js) — for linking a source PSD, script, brief, or
     any other file too big/impractical to embed as base64. */

  function createFileRefCard(x, y) {
    KanvazBridge.openRefFileDialog(null).then(function(p) {
      if (!p) return; /* cancelled — never create an empty, useless card */
      createFileRefCardAtPath(x, y, p);
    }).catch(function(e) { console.warn('[Kanvaz] openRefFileDialog IPC failed:', e); });
  }

  /* Extracted from createFileRefCard() above so a caller that already
     HAS a path (the MCP Bridge official plugin's addReference tool , 
     see official-plugins/mcp-bridge — is the reason this exists) can
     build the exact same card without an OS file-picker dialog in the
     way. Returns the new card, or null if p is falsy. */
  function createFileRefCardAtPath(x, y, p) {
    if (!p) return null;
    var id = nextId();
    /* Direct feedback: a file-reference card pointing at something with
       a real inline preview (PDF, or now an image) needs real room to
       show it, the old flat 220x90 "compact icon + label" default
       looked fine for a plain .zip/.docx reference but absurd for a
       preview-capable one. Tracked as its own remembered-size bucket
       ('file-preview') separate from plain file refs ('file') so
       resizing one category never drags the other's default around
       with it, you don't want a big image preview's remembered size
       forcing a plain-icon .zip card to also default huge, or vice
       versa. */
    var isPreviewable = isPdfPath(p) || isImagePath(p) || isTextPreviewPath(p) || isAdobePath(p) || isHdrPath(p) || isKraPath(p);
    var size = isPreviewable ? sizeFor('file-preview', 340, 260) : sizeFor('file', 220, 90);
    var card = {
      id:       id,
      type:     'file',
      dataUrl:  null,
      name:     basenameOf(p),
      path:     p,
      x:        x,
      y:        y,
      w:        size.w,
      h:        size.h,
      z:        ++zCounter,
      pinned:   false,
      annotations: []
    };
    cards[id] = card;
    renderCard(card);
    selectCard(id);
    updateEmptyState();
    updateCount();
    if (typeof KanvazHistory !== 'undefined') KanvazHistory.push();
    emitCardEvent('cardCreate', card);
    return card;
  }

  /* ── Create a plugin-registered card type ──
     typeId must be currently registered via KanvazPluginAPI.registerCardType
     with a create(x,y) function. The plugin's create() supplies whatever
     content fields it wants (name, w, h, pluginData); Kanvaz always
     assigns id/type/z/pinned/annotations itself so a plugin can never
     collide with another card's id or corrupt z-order bookkeeping. */
  function createPluginCard(typeId, x, y) {
    if (typeof KanvazPluginAPI === 'undefined' || !KanvazPluginAPI._createCard) return null;
    var partial = KanvazPluginAPI._createCard(typeId, x, y) || {};

    /* Audit fix: `partial.w || 200` only caught falsy values (0, NaN,
       undefined) — a negative number or a non-numeric string like
       "200px" passed straight through. A string w/h silently corrupts
       startResize()'s aspectRatio math (string concatenation instead of
       division → NaN/Infinity) and canvas.js's zoomFit() bounding box
       (c.x + c.w becomes string concat, so that card is silently
       excluded from the fit-all bounds) on every subsequent resize/fit.
       Number(...) + isFinite(...) rejects anything that isn't a real,
       usable number, and the CARD_MIN_W/H floor (already enforced on
       every other creation path — see createFromMedia above) stops a
       plugin from creating a degenerate near-zero card with broken
       resize-handle geometry. */
    var w = Number(partial.w);
    if (!isFinite(w) || w <= 0) w = 200;
    w = Math.max(CARD_MIN_W, w);

    var h = Number(partial.h);
    if (!isFinite(h) || h <= 0) h = 150;
    h = Math.max(CARD_MIN_H, h);

    var id = nextId();
    var card = {
      id:          id,
      type:        typeId,
      dataUrl:     partial.dataUrl !== undefined ? partial.dataUrl : null,
      name:        partial.name !== undefined ? partial.name : typeId,
      path:        partial.path !== undefined ? partial.path : null,
      x:           x,
      y:           y,
      w:           w,
      h:           h,
      z:           ++zCounter,
      pinned:      false,
      pluginData:  partial.pluginData || null,
      annotations: []
    };

    cards[id] = card;
    renderCard(card);
    selectCard(id);
    updateEmptyState();
    updateCount();
    if (typeof KanvazHistory !== 'undefined') KanvazHistory.push();
    emitCardEvent('cardCreate', card);
    return card;
  }

  /* No Node `path` module in the renderer (contextIsolation) — just
     split on whichever slash the OS used. */
  function basenameOf(p) {
    var parts = p.split(/[\\/]/);
    return parts[parts.length - 1] || p;
  }

  /* ── Render card DOM ──
     NOTE: el.id AND el.dataset.cardId are both set to card.id.
     el.id is used by ~15 lookup sites (document.getElementById).
     el.dataset.cardId is the source of truth for delegated handlers
     resolving DOM → data via closest('.card'). Both always match. */

  function renderCard(card) {
    var el = document.createElement('div');
    el.id = card.id;
    el.dataset.cardId = card.id;
    el.className = 'card card-' + card.type;
    el.style.left   = card.x + 'px';
    el.style.top    = card.y + 'px';
    el.style.width  = card.w + 'px';
    el.style.height = card.h + 'px';
    el.style.zIndex = zFor(card);
    applyRot(el, card);

    if (card.type === 'image') {
      buildImageCard(el, card);
    } else if (card.type === 'gif') {
      buildGifCard(el, card);
    } else if (card.type === 'video') {
      buildVideoCard(el, card);
    } else if (card.type === 'audio') {
      buildAudioCard(el, card);
    } else if (card.type === 'note') {
      buildNoteCard(el, card);
    } else if (card.type === 'text') {
      buildTextCard(el, card);
    } else if (card.type === 'color') {
      buildColorCard(el, card);
    } else if (card.type === 'url') {
      buildUrlCard(el, card);
    } else if (card.type === 'file') {
      buildFileRefCard(el, card);
    } else if (card.type === 'model3d') {
      buildModel3DCard(el, card);
    } else if (typeof KanvazPluginAPI !== 'undefined' && KanvazPluginAPI._hasCardType(card.type)) {
      buildPluginCard(el, card);
    } else {
      buildUnknownCard(el, card);
    }

    /* Text cards are a bare floating label — skip the name-strip/badge
       chrome entirely (buildCardBar). Tag editing moved to the
       Properties panel only (v8.9.0, direct request) — every card type
       used to also get an in-card tag bar here or inside buildCardBar
       below; neither builds one anymore. */
    if (card.type !== 'text') {
      buildCardBar(el, card);
    }
    buildPinIndicator(el);
    buildResizeHandles(el);
    if (card.hidden) el.classList.add('card-layer-hidden');

    world.appendChild(el);
  }

  /* ── Plugin-registered card types (4.2.0) ──
     Renders via the registering plugin's own render(el, card). If the
     plugin that owns this type isn't currently loaded (disabled/removed
     since the board was saved) — or its render() throws — this falls
     through to buildUnknownCard() instead of taking anything else down,
     same graceful-degradation principle as missing media. */
  function buildPluginCard(el, card) {
    try {
      /* Audit fix: the def lookup itself used to run OUTSIDE this try
         block — if _getCardType ever returned something without a
         .render method (or threw), the exception escaped buildPluginCard
         entirely and propagated up into renderCard()/deserialise()'s
         load loop, uncaught. Moved inside so ANY failure in this
         function — lookup or render — degrades to buildUnknownCard. */
      var def = KanvazPluginAPI._getCardType(card.type);
      if (!def || typeof def.render !== 'function') {
        throw new Error('no render() registered for type "' + card.type + '"');
      }
      def.render(el, card);
    } catch (e) {
      console.error('[Kanvaz Plugin] render() failed for card type "' + card.type + '":', e.message);
      buildUnknownCard(el, card);
    }
  }

  /* A card whose type is neither a built-in nor a currently-registered
     plugin type. Shows a clear, calm placeholder instead of a blank or
     broken card — the rest of the board is unaffected. */
  function buildUnknownCard(el, card) {
    /* Audit fix: buildUnknownCard() can now be reached AFTER a plugin's
       render() already partially built content and then threw partway
       through (e.g. appended a <video>, set .src, started playback,
       then threw on a later line) — without clearing first, the
       placeholder was simply appended alongside whatever the broken
       render left behind, showing both at once and leaking any
       listeners/media the partial render started. Clearing first is a
       harmless no-op on the normal "type was never registered at all"
       path, since el is already empty there. */
    el.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'card-unknown-type';
    wrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;gap:6px;padding:10px;text-align:center;color:var(--color-text-3);';
    var icon = document.createElement('div');
    icon.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9.5 9a2.5 2.5 0 015 0c0 1.5-2 1.8-2 3.5"/><circle cx="12.5" cy="16" r="0.6" fill="currentColor" stroke="none"/></svg>';
    var label = document.createElement('div');
    label.style.cssText = 'font-size:11px;line-height:1.4;';
    label.textContent = 'Unknown card type, needs plugin: ' + card.type;
    wrap.appendChild(icon);
    wrap.appendChild(label);
    el.appendChild(wrap);
  }

  /* ══════════════════════════════════════════════════════════════
     PHASE 2 shared media-card helpers — skeleton loading shimmer,
     themed error state + Relink, and a persistent annotation dot.
     Used by image/GIF/video (the three types that load an async
     media element and can be annotated).
     ══════════════════════════════════════════════════════════════ */

  var BROKEN_MEDIA_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/><line x1="4" y1="4" x2="20" y2="20" stroke="var(--color-red)"/></svg>';
  var ANNOTATION_DOT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>';

  function removeSkeleton(el) {
    var sk = el.querySelector('.card-skeleton');
    if (!sk) return;
    sk.classList.add('card-skeleton-out');
    setTimeout(function() {
      if (sk.parentNode) sk.parentNode.removeChild(sk);
    }, 220);
  }

  /* Skeleton + spinner both gone — used once a video's first frame (or
     an image's pixels) has actually rendered. */
  function clearLoadingState(el) {
    removeSkeleton(el);
    var sp = el.querySelector('.card-spinner');
    if (sp && sp.parentNode) sp.parentNode.removeChild(sp);
  }

  /* ── Audio waveform generator ──
     Decodes the audio buffer and downsamples it to a handful of peak
     values so it can be rendered as a subtle static bar-chart behind
     the icon area. Best-effort: any failure (unsupported format,
     decode error) just leaves the waveform empty — never blocks
     playback, which works independently via the <audio> element. */
  var WAVEFORM_BARS = 32;

  function generateWaveform(dataUrl, callback) {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || typeof fetch === 'undefined') {
      callback(null);
      return;
    }
    fetch(dataUrl)
      .then(function(res) { return res.arrayBuffer(); })
      .then(function(buf) {
        var ctx = new AudioCtx();
        return ctx.decodeAudioData(buf);
      })
      .then(function(audioBuffer) {
        var raw = audioBuffer.getChannelData(0);
        var blockSize = Math.max(1, Math.floor(raw.length / WAVEFORM_BARS));
        var peaks = [];
        for (var i = 0; i < WAVEFORM_BARS; i++) {
          var start = i * blockSize;
          var max = 0;
          for (var j = 0; j < blockSize; j++) {
            var v = Math.abs(raw[start + j] || 0);
            if (v > max) max = v;
          }
          peaks.push(max);
        }
        callback(peaks);
      })
      .catch(function() { callback(null); });
  }

  /* Persistent top-left dot shown whenever a card has annotations —
     unlike the hover-only card bar, this stays visible so it's always
     clear at a glance which cards have markup on them. */
  function buildAnnotationDot(el, card) {
    var existing = el.querySelector('.card-annotation-dot');
    if (existing) existing.parentNode.removeChild(existing);
    if (card.annotations && card.annotations.length) {
      var dot = document.createElement('div');
      dot.className = 'card-annotation-dot';
      dot.title = 'Has annotations';
      dot.innerHTML = ANNOTATION_DOT_ICON;
      el.appendChild(dot);
    }
  }

  /* Live refresh for the annotation dot — card.annotations only gets
     populated at save/load time (see serialise/deserialise), so mid-
     session drawing or clearing needs to check annotate.js's actual
     live stroke list instead. Called from annotate.js after a stroke
     is added and after "Clear annotations". */
  function refreshAnnotationDot(id) {
    var el = document.getElementById(id);
    var card = cards[id];
    if (!el || !card) return;
    var count = (typeof KanvazAnnotate !== 'undefined' && KanvazAnnotate.getStrokes)
      ? KanvazAnnotate.getStrokes(id).length
      : (card.annotations || []).length;
    var existing = el.querySelector('.card-annotation-dot');
    if (count > 0 && !existing) {
      var dot = document.createElement('div');
      dot.className = 'card-annotation-dot';
      dot.title = 'Has annotations';
      dot.innerHTML = ANNOTATION_DOT_ICON;
      el.appendChild(dot);
    } else if (count === 0 && existing) {
      existing.parentNode.removeChild(existing);
    }
  }

  function addRelinkButton(el, card) {
    var bar = el.querySelector('.card-bar');
    if (!bar || bar.querySelector('.card-relink-btn')) return;
    var btn = document.createElement('button');
    btn.className = 'card-relink-btn';
    btn.textContent = 'Relink';
    btn.title = 'Choose a replacement file';
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      relinkCard(card.id);
    });
    bar.appendChild(btn);
  }

  function showMediaError(el, card, reason) {
    if (el.querySelector('.card-error-state')) return;
    el.classList.add('card-error');
    var box = document.createElement('div');
    box.className = 'card-error-state';
    var icon = document.createElement('div');
    icon.className = 'card-error-icon';
    icon.innerHTML = BROKEN_MEDIA_ICON;
    var name = document.createElement('div');
    name.className = 'card-error-name ellipsis';
    name.textContent = card.name || 'Missing media';
    box.appendChild(icon);
    box.appendChild(name);
    if (reason) {
      var reasonEl = document.createElement('div');
      reasonEl.className = 'card-error-reason';
      reasonEl.textContent = reason;
      box.appendChild(reasonEl);
    }
    el.appendChild(box);
    /* Relink still makes sense even for a codec failure, not just a
       moved/missing file — the user may have another take of the same
       clip already encoded as MP4/WebM sitting right next to this one. */
    addRelinkButton(el, card);
  }

  /* ── Relink — pick a replacement file for a card with missing/broken
     media (source file moved or deleted). Same load pipeline as
     drag-drop, just entered via a file dialog instead of a drop. ── */
  function relinkCard(id) {
    var card = cards[id];
    if (!card) return;
    KanvazBridge.openMediaDialog().then(function(p) {
      if (!p) return;
      var ext = p.split('.').pop().toLowerCase();
      var loader = KanvazMedia.MODEL_EXTS.indexOf(ext) !== -1 ? KanvazMedia.loadModelFromPath :
        (KanvazMedia.EXTERNAL_CONVERT_EXTS.indexOf(ext) !== -1 ? KanvazMedia.loadExternalModelFromPath : KanvazMedia.loadFromPath);
      loader(p, function(result, err) {
        if (err || !result) {
          KanvazUI.toast('Could not load replacement file', 'error');
          return;
        }
        if (result.type !== card.type) {
          KanvazUI.toast('Replacement must also be a ' + card.type + ' file', 'error');
          return;
        }
        card.dataUrl  = result.dataUrl;
        card.name     = result.name;
        card.path     = result.originalPath;
        card.naturalW = result.naturalW;
        card.naturalH = result.naturalH;
        if (result.type === 'model3d') {
          card.modelFormat = result.modelFormat;
          /* Bug-bounty fix: this is a third, independent field-copy list
             (buildFullCardRecord and createFromMedia are the other two,
             both already caught missing new card fields this session) —
             missed here too. Without it, Relinking an .obj to a DIFFERENT
             file kept card.modelFormat === 'obj' (so the 'obj' loader
             branch still runs) while card.mtlText stayed the PREVIOUS
             file's material text, silently applying a stale, unrelated
             material to the newly relinked model. */
          card.mtlText = result.mtlText || null;
        }

        var el = document.getElementById(id);
        if (el) {
          el.classList.remove('card-error');
          var errBox = el.querySelector('.card-error-state');
          if (errBox) errBox.parentNode.removeChild(errBox);
          var relinkBtn = el.querySelector('.card-relink-btn');
          if (relinkBtn) relinkBtn.parentNode.removeChild(relinkBtn);
          rebuildCardMedia(el, card);
          var nameEl = el.querySelector('.card-bar-title');
          if (nameEl) nameEl.textContent = card.name;
        }
        KanvazApp.markDirty();
        KanvazHistory.push();
        emitCardEvent('cardUpdate', card);
        KanvazUI.toast('Relinked', 'success');
      });
    }).catch(function(e) { console.warn('[Kanvaz] openMediaDialog IPC failed:', e); });
  }

  /* Rebuilds just the media portion of a card (image/gif/video/audio
     element + skeleton/error state) in place, leaving the card bar,
     pin indicator and resize handles untouched. Used by Relink after a
     successful reload. */
  function rebuildCardMedia(el, card) {
    var KEEP_CLASSES = ['card-bar', 'card-pin', 'resize-handle', 'rotate-handle'];
    var toRemove = [];
    for (var i = 0; i < el.children.length; i++) {
      var child = el.children[i];
      var keep = false;
      for (var k = 0; k < KEEP_CLASSES.length; k++) {
        if (child.classList.contains(KEEP_CLASSES[k])) { keep = true; break; }
      }
      if (!keep) toRemove.push(child);
    }
    for (var r = 0; r < toRemove.length; r++) el.removeChild(toRemove[r]);

    /* Relinking a 3D model swaps in a brand new viewer/scene — the old
       one's GPU resources (geometry/material/texture/renderer) must be
       released first or they leak exactly like a delete-without-dispose
       would. */
    disposeModel3D(card.id);

    if (card.type === 'image')        buildImageCard(el, card);
    else if (card.type === 'gif')     buildGifCard(el, card);
    else if (card.type === 'video')   buildVideoCard(el, card);
    else if (card.type === 'audio')   buildAudioCard(el, card);
    else if (card.type === 'model3d') buildModel3DCard(el, card);
  }

  /* ── Image card ── */

  function buildImageCard(el, card) {
    if (!card.objectFit) card.objectFit = 'cover';

    var skeleton = document.createElement('div');
    skeleton.className = 'card-skeleton';
    el.appendChild(skeleton);

    var img = document.createElement('img');
    img.src = card.dataUrl;
    img.style.cssText = 'display:block;width:100%;height:100%;object-fit:' + card.objectFit + ';pointer-events:none;filter:' + getFilterCss(card) + ';';
    applyCropToImg(img, card);

    img.onload = function() {
      removeSkeleton(el);
      var meta = el.querySelector('.card-bar-meta');
      if (meta) meta.textContent = 'Image · ' + cropMetaSize(img, card);
    };
    img.onerror = function() {
      removeSkeleton(el);
      img.style.display = 'none';
      showMediaError(el, card);
    };

    el.appendChild(img);
    buildAnnotationDot(el, card);
  }

  /* Non-destructive image/video adjustments — brightness/contrast/
     saturation, applied as a CSS filter() on the img/video element
     itself (never touching card.dataUrl), so they're free to change or
     reset at any time with no re-encoding and no quality loss. Filter
     functions at 100% are a visual no-op, so a card that's never had
     any of these touched renders identically whether the properties
     exist on it or not — safe to always emit the full filter string
     rather than conditionally omitting default terms. */
  function getFilterCss(card) {
    /* Loose null check on purpose: a deserialised card's missing fields
       come back as `null` (see buildFullCardRecord's whitelist), not
       `undefined` — a strict undefined check here would pass `null`
       straight into the CSS string as "brightness(null%)", a silently
       broken filter that visually does nothing but isn't the same as
       actually having no filter set. */
    var b = (card.adjustBrightness != null) ? card.adjustBrightness : 100;
    var c = (card.adjustContrast != null) ? card.adjustContrast : 100;
    var s = (card.adjustSaturate != null) ? card.adjustSaturate : 100;
    return 'brightness(' + b + '%) contrast(' + c + '%) saturate(' + s + '%)';
  }

  function setAdjustment(id, key, value) {
    var card = cards[id];
    if (!card) return;
    card[key] = value;
    var el = document.getElementById(id);
    if (el) {
      var media = el.querySelector('img, video');
      if (media) media.style.filter = getFilterCss(card);
    }
    KanvazApp.markDirty();
  }

  /* 9.5.2 — text card font-size/color, callable from Properties
     (renderTextSection) and from buildTextCard's own in-place mini
     toolbar — same setter either way keeps them permanently in sync. */
  function setTextFontSize(id, value) {
    var card = cards[id];
    if (!card || card.type !== 'text') return;
    value = parseFloat(value);
    if (!isFinite(value)) return;
    card.fontSize = Math.max(TEXT_FONT_SIZE_MIN, Math.min(TEXT_FONT_SIZE_MAX, value));
    var el = document.getElementById(id);
    var ta = el && el.querySelector('.text-body');
    if (ta) ta.style.fontSize = card.fontSize + 'px';
    KanvazApp.markDirty();
  }
  function setTextColor(id, hex) {
    var card = cards[id];
    if (!card || card.type !== 'text' || typeof hex !== 'string') return;
    card.textColor = hex;
    var el = document.getElementById(id);
    var ta = el && el.querySelector('.text-body');
    if (ta) ta.style.color = hex;
    KanvazApp.markDirty();
  }

  /* Layer visibility (Layers panel eye icon) — a persistent per-card
     `hidden` flag, distinct from Isolate View's transient
     `.card-isolated-hidden` class (that one clears itself on exit;
     this one is a real saved property, same class of thing as
     `pinned`). Applied via its own CSS class so the two mechanisms
     never fight over the same class name. */
  function toggleCardVisibility(id) {
    var card = cards[id];
    if (!card) return;
    card.hidden = !card.hidden;
    var el = document.getElementById(id);
    if (el) el.classList.toggle('card-layer-hidden', card.hidden);
    KanvazApp.markDirty();
    KanvazHistory.push();
    refreshLayersIfOpen();
  }

  /* Direct feedback: "layer labels? to highlight any layer if user
     wants... since locking is diff pinning": a purely visual "make
     this one easy to spot in a long list" marker for the Layers panel,
     deliberately named `highlighted` rather than reusing "pin" (the
     existing `pinned` field already means lock throughout this app's
     UI, see the lockBtn icon's own comment in renderLayersInto).
     No visibility/lock side effects, same persist pattern as
     toggleCardVisibility just above. */
  function toggleHighlight(id) {
    var card = cards[id];
    if (!card) return;
    card.highlighted = !card.highlighted;
    KanvazApp.markDirty();
    KanvazHistory.push();
    refreshLayersIfOpen();
  }

  /* ── Layers panel ── Sidebar tab (icon rail, sidepanel.js) listing
     every card in top-to-bottom z-order — closest thing this app has
     to Photoshop/Figma's Layers panel. Click a row to select that card
     (selecting no longer bumps z-order on its own — see below), an eye
     icon toggles `hidden` (a real persisted property), a lock icon
     reuses the existing `pinned` concept (a locked layer already means
     "can't be dragged" in this app, no need to invent a second flag
     that means the same thing). Rows are drag-to-reorder (see
     `reorderLayers`) and right-click-able (same context menu as an
     on-canvas card). */
  var draggedLayerId = null;

  function renderLayersInto(container) {
    container.innerHTML = '';

    var title = document.createElement('div');
    title.style.cssText = 'font-size:11px;color:var(--color-text-3);text-transform:uppercase;letter-spacing:0.06em;padding:14px 14px 8px;';
    title.textContent = 'Layers';
    title.className = 'ly-hd';
    container.appendChild(title);

    var allIds = getAllIds();
    if (!allIds.length) {
      var empty = document.createElement('div');
      empty.style.cssText = 'text-align:center;color:var(--color-text-3);font-size:12px;padding:24px 14px;line-height:1.5;';
      empty.textContent = 'No layers on this board yet.';
      container.appendChild(empty);
      return;
    }

    /* Topmost (highest z) first, matching Photoshop/Figma's own layer
       ordering convention. */
    allIds.sort(function(a, b) { return (cards[b].z || 0) - (cards[a].z || 0); });

    var list = document.createElement('div');
    list.className = 'ly-list';
    list.style.cssText = 'padding:0 8px 14px;';

    var selectedIdsNow = getSelectedIds();
    var selectedSet = {};
    for (var s = 0; s < selectedIdsNow.length; s++) selectedSet[selectedIdsNow[s]] = true;

    for (var i = 0; i < allIds.length; i++) {
      (function(id) {
        var card = cards[id];
        if (!card) return;

        var row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 8px;padding-left:6px;border-radius:5px;cursor:pointer;font-family:var(--font-ui);font-size:12px;' +
          /* Highlight star (below) uses a left accent border instead of
             its own background, so it stacks visibly with the separate
             selected-row background rather than one hiding the other —
             a row can be both selected AND highlighted at once. */
          'border-left:3px solid ' + (card.highlighted ? 'var(--color-amber)' : 'transparent') + ';' +
          (selectedSet[id] ? 'background:var(--color-accent-bg);color:var(--color-text);' : 'color:var(--color-text-2);');
        row.onmouseenter = function() { if (!selectedSet[id]) row.style.background = 'var(--color-surface-2)'; };
        row.onmouseleave = function() { if (!selectedSet[id]) row.style.background = 'transparent'; };
        /* Real bug caught live (manual double-click did nothing): every
           click here rebuilds the whole list via renderLayersInto,
           including the FIRST of the two clicks that make up a native
           double-click. That destroys the original name span before
           the browser ever gets to fire its 'dblclick' event on it, so
           the rename handler below always found a detached element and
           silently bailed. e.detail is the browser's own click-count
           for this sequence (1 for a lone click, 2 for the second click
           of a double-click within the OS's double-click interval) , 
           skipping the rebuild on detail > 1 leaves that second click's
           target (which the browser resolves fresh, same visual spot)
           intact for 'dblclick' to fire on right after. */
        row.onclick = function(e) {
          if (e.detail > 1) return;
          selectCard(id);
          renderLayersInto(container);
        };

        /* Right-click a layer row for the same context menu the canvas
           card itself uses (Rename, Pin, Bring to front/Send to back,
           Delete, etc.) — previously the row had no contextmenu handler
           at all, so right-clicking it did nothing.
           selectCard() below triggers emitSelectionChange() ->
           refreshLayersIfOpen(), which calls renderLayersInto() and
           rebuilds every row SYNCHRONOUSLY before this function even
           gets to the menu call, the exact same "rebuilt out from
           under me" hazard the double-click fix above exists for. Any
           `nameEl` captured in this closure is stale by then, so the
           Rename override looks its row's name span up fresh, by id,
           at click time instead of relying on one. */
        row.oncontextmenu = function(e) {
          e.preventDefault();
          e.stopPropagation();
          selectCard(id);
          if (typeof KanvazUI !== 'undefined') {
            KanvazUI.showCardContextMenu(e.clientX, e.clientY, card, function() {
              var freshContainer = document.getElementById('side-panel-content') || container;
              var freshNameEl = freshContainer.querySelector('[data-layer-name-for="' + id + '"]');
              if (freshNameEl) startLayerRowRename(id, freshNameEl, freshContainer);
            });
          }
        };

        /* Drag-to-reorder: dragging a row above/below another changes
           that card's z-order directly, mirroring Photoshop/Figma's own
           layers-list behavior. Selecting a row no longer bumps it to
           the front on its own (see the plain click handler above) —
           that was fighting this exact workflow, since clicking a card
           to inspect it before reordering would silently move it to the
           top first. */
        row.draggable = true;
        row.ondragstart = function(e) {
          draggedLayerId = id;
          e.dataTransfer.effectAllowed = 'move';
          row.style.opacity = '0.4';
        };
        row.ondragend = function() {
          row.style.opacity = '';
          draggedLayerId = null;
        };
        row.ondragover = function(e) {
          if (!draggedLayerId || draggedLayerId === id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          row.style.borderTop = '2px solid var(--color-accent)';
        };
        row.ondragleave = function() {
          row.style.borderTop = '';
        };
        row.ondrop = function(e) {
          e.preventDefault();
          row.style.borderTop = '';
          if (!draggedLayerId || draggedLayerId === id) return;
          var order = allIds.slice();
          var fromIdx = order.indexOf(draggedLayerId);
          if (fromIdx === -1) return;
          order.splice(fromIdx, 1);
          var toIdx = order.indexOf(id);
          if (toIdx === -1) return;
          order.splice(toIdx, 0, draggedLayerId);
          reorderLayers(order);
          renderLayersInto(container);
        };

        /* Direct feedback: "add grouping of layers like maya does" —
           card grouping already exists at the data level (groupId,
           Ctrl+G/Ctrl+Shift+G, v7.19.0), this panel just never showed
           it. Full collapsible tree nesting (Maya Outliner's own model)
           is a bigger UI commitment than this pass scopes to; a small
           clickable group glyph that selects every member in one click
           delivers the real, requested value (spot and grab a whole
           group from the layer list) without it. Only shown for a
           group of 2+ — a lone leftover member with no other cards
           sharing its groupId (e.g. after the rest were deleted) isn't
           meaningfully "a group" to indicate. */
        var groupMembers = card.groupId ? getGroupMembers(card.groupId) : [];
        if (groupMembers.length > 1) {
          var groupBtn = document.createElement('span');
          groupBtn.title = 'Part of a group (' + groupMembers.length + '): click to select all';
          groupBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M10 6.5h4a3.5 3.5 0 0 1 3.5 3.5v4"/></svg>';
          groupBtn.style.cssText = 'cursor:pointer;line-height:0;color:var(--color-text-3);flex-shrink:0;';
          groupBtn.onclick = function(e) {
            e.stopPropagation();
            setMultiSelection(groupMembers);
            renderLayersInto(container);
          };
          row.appendChild(groupBtn);
        }

        var nameEl = document.createElement('span');
        nameEl.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        /* Terminology audit fix: this used to build its own fallback
           label (charAt(0).toUpperCase() + slice(1)), which gives "Url"
           instead of "URL", "Gif" instead of "GIF", "Model3d" instead of
           "3D", the exact display names the app already has, via
           getCardTypeLabel()/CARD_TYPE_LABELS above, just not reused
           here. */
        nameEl.textContent = (card.name && card.name.trim()) ? card.name : getCardTypeLabel(card);
        nameEl.title = 'Double-click to rename';
        nameEl.dataset.layerNameFor = id;
        nameEl.ondblclick = function(e) {
          e.stopPropagation();
          startLayerRowRename(id, nameEl, container);
        };
        row.appendChild(nameEl);

        /* "Highlight any layer" — named `highlighted`, not "pin", because
           `pinned` already means lock throughout this app's UI (see the
           comment on lockBtn just below). Reusing "pin" here would give
           the same word two meanings in the same panel. */
        var starBtn = document.createElement('span');
        starBtn.title = card.highlighted ? 'Remove highlight' : 'Highlight';
        starBtn.innerHTML = card.highlighted
          ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>'
          : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
        starBtn.style.cssText = 'cursor:pointer;line-height:0;color:' + (card.highlighted ? 'var(--color-amber)' : 'var(--color-text-2)') + ';opacity:' + (card.highlighted ? '1' : '0.45') + ';';
        starBtn.onclick = function(e) {
          e.stopPropagation();
          toggleHighlight(id);
          renderLayersInto(container);
        };
        row.appendChild(starBtn);

        /* Labeled "Pin"/"Unpin", not "Lock"/"Unlock" — this is the exact
           same `pinned` property the rest of the app already has a name
           for (right-click menu, the P shortcut, the Shortcuts overlay
           all say "Pin"). The lock icon is just a clear visual metaphor
           for what pinning does; the words shouldn't invent a second
           name for a concept that already has one. */
        /* Feather Icons (MIT License, see THIRD_PARTY_NOTICES.md) —
           individual paths copied inline, same pattern already used for
           every other icon in this app, rather than colored emoji glyphs
           that clash with the rest of the UI's flat line-icon look. */
        var lockBtn = document.createElement('span');
        lockBtn.title = card.pinned ? 'Unpin' : 'Pin';
        lockBtn.innerHTML = card.pinned
          ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
          : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';
        lockBtn.style.cssText = 'cursor:pointer;line-height:0;color:var(--color-text-2);opacity:' + (card.pinned ? '1' : '0.45') + ';';
        lockBtn.onclick = function(e) {
          e.stopPropagation();
          togglePin(id);
          renderLayersInto(container);
        };
        row.appendChild(lockBtn);

        var eyeBtn = document.createElement('span');
        eyeBtn.title = card.hidden ? 'Show' : 'Hide';
        eyeBtn.innerHTML = card.hidden
          ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
          : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
        eyeBtn.style.cssText = 'cursor:pointer;line-height:0;color:var(--color-text-2);opacity:' + (card.hidden ? '0.6' : '1') + ';';
        eyeBtn.onclick = function(e) {
          e.stopPropagation();
          toggleCardVisibility(id);
          renderLayersInto(container);
        };
        row.appendChild(eyeBtn);

        list.appendChild(row);
      })(allIds[i]);
    }

    container.appendChild(list);
  }

  /* Double-click a Layers row's name to rename inline — planned as
     follow-up work after the panel's first pass (v7.20.0), built now.
     Writes through updateCardData(id, {name: val}), the same single
     path startRenameCard() (the on-canvas card-bar rename) already
     uses — not a second, parallel rename mechanism — so a commit here
     fires the exact same 'cardUpdate' event and refreshLayersIfOpen()
     redraws the whole list with the new name for free. Mirrors
     startRenameCard()'s own event-guarding exactly (stop mousedown/
     click/dblclick/keydown from bubbling into the row's onclick, which
     would otherwise re-select/re-render mid-edit; Enter commits,
     Escape or an empty/unchanged value cancels). */
  function startLayerRowRename(id, nameEl, container) {
    var card = cards[id];
    if (!card || !nameEl.parentNode) return;
    var parent = nameEl.parentNode;

    var input = document.createElement('input');
    input.type = 'text';
    input.value = card.name || '';
    input.style.cssText = 'flex:1;min-width:0;background:var(--color-surface-2);border:1px solid var(--color-accent);border-radius:4px;color:var(--color-text);font-family:var(--font-ui);font-size:12px;padding:2px 6px;';

    parent.replaceChild(input, nameEl);
    input.focus();
    input.select();

    var done = false;
    function finish(commit) {
      if (done) return;
      done = true;
      el.classList.remove('renaming');
      var val = input.value.trim();
      if (commit && val && val !== card.name) {
        updateCardData(id, { name: val });
        return;
      }
      /* Cancelled, empty, or unchanged — updateCardData never ran (so
         refreshLayersIfOpen() never fired), and the input is still
         sitting in the live DOM. Just redraw the whole panel to put
         the plain name label back. */
      renderLayersInto(container);
    }

    input.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    input.addEventListener('click',     function(e) { e.stopPropagation(); });
    input.addEventListener('dblclick',  function(e) { e.stopPropagation(); });
    input.addEventListener('keydown', function(e) {
      e.stopPropagation();
      if (e.key === 'Enter')  { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', function() { finish(true); });
  }

  function refreshLayersIfOpen() {
    if (typeof KanvazSidePanel === 'undefined' || !KanvazSidePanel.isSectionOpen || !KanvazSidePanel.isSectionOpen('layers')) return;
    var container = document.getElementById('side-panel-content');
    if (container) renderLayersInto(container);
  }

  /* Toggle object-fit cover ↔ contain (right-click menu, image cards only) */
  function toggleObjectFit(id) {
    var card = cards[id];
    if (!card || card.type !== 'image') return;
    card.objectFit = (card.objectFit === 'contain') ? 'cover' : 'contain';
    var el = document.getElementById(id);
    if (el) {
      var img = el.querySelector('img');
      if (img) img.style.objectFit = card.objectFit;
    }
    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
  }

  /* ── Crop (issue 26) ──
     Non-destructive: card.crop is four fractions of the picture's natural
     size. The picture is never touched. object-view-box crops the source
     before object-fit runs, so Cover and Contain both keep working. */
  function applyCropToImg(img, card) {
    if (!img) return;
    img.style.objectViewBox = KanvazCropUtils.viewBoxCss(card.crop);
  }

  /* "1024 × 768" for the card bar, with the cropped size and a note when the
     card is cropped. */
  function cropMetaSize(img, card) {
    var label = KanvazCropUtils.sizeLabel(img.naturalWidth, img.naturalHeight, card.crop);
    return card.crop ? label + ' (cropped)' : label;
  }

  function getCrop(id) {
    var card = cards[id];
    return card && card.crop ? { x: card.crop.x, y: card.crop.y, w: card.crop.w, h: card.crop.h } : null;
  }

  /* Height the card needs so the cropped region fills its frame at the card's
     current width. GIF cards keep their 24px bar below the picture. */
  function frameHeightFor(card, natW, natH, crop) {
    var size = KanvazCropUtils.croppedSize(natW, natH, crop);
    var bar = (card.type === 'gif') ? 24 : 0;
    return Math.max(40, Math.round(card.w * size.h / size.w) + bar);
  }

  /* Sets, changes or clears (null) a card's crop. The frame follows the crop
     so the cropped picture fills it; Cover and Contain still apply. One undo
     step. Returns true when something changed. */
  function setCrop(id, crop) {
    var card = cards[id];
    if (!card || (card.type !== 'image' && card.type !== 'gif')) return false;
    var next = KanvazCropUtils.sanitize(crop);
    /* null clears the crop. So does a crop of the whole picture. Anything
       else that fails validation is refused and leaves the card alone. */
    if (crop != null && next === null && !KanvazCropUtils.isWholePicture(crop)) return false;
    var prev = card.crop || null;
    if (JSON.stringify(prev) === JSON.stringify(next)) return false;
    card.crop = next;
    var el = document.getElementById(id);
    var img = el ? el.querySelector('img') : null;
    applyCropToImg(img, card);
    var natW = (img && img.naturalWidth) || card.naturalW || 0;
    var natH = (img && img.naturalHeight) || card.naturalH || 0;
    if (natW && natH) {
      var cropSettings = (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : null;
      if (cropSettings && cropSettings.cropMode === 'keep') {
        /* beta lab issue 2: the card keeps exactly the size the person set. */
      } else {
        /* Default: the card shrinks to the cropped part at the same scale, so the picture is not enlarged. */
        var bar = (card.type === 'gif') ? 24 : 0;
        var pw = prev ? prev.w : 1, ph = prev ? prev.h : 1, nw = next ? next.w : 1, nh = next ? next.h : 1;
        /* Issue 46: the card also moves by what was cut from the left and top, so the kept part
           stays exactly where it was on the board. Pixels per picture fraction before the change: */
        var cutMove = KanvazCropUtils.shiftForCrop(prev, next, card.w, card.h - bar);
        var oldW = card.w, oldH = card.h, oldX = card.x, oldY = card.y;
        card.w = Math.max(40, Math.round(card.w * nw / pw));
        card.h = Math.max(40, Math.round((card.h - bar) * nh / ph) + bar);
        /* The kept part's centre moves by the cut plus half the size change, in the card's own axes. On a turned
           card those axes are turned too, so the move is turned with it. With no rotation this is just x + cut. */
        var localShift = { x: cutMove.dx + (card.w - oldW) / 2, y: cutMove.dy + (card.h - oldH) / 2 };
        var worldShift = card.rot ? rotPoint(localShift.x, localShift.y, card.rot) : localShift;
        card.x = Math.round(oldX + oldW / 2 + worldShift.x - card.w / 2);
        card.y = Math.round(oldY + oldH / 2 + worldShift.y - card.h / 2);
        if (el) { el.style.width = card.w + 'px'; el.style.height = card.h + 'px'; el.style.left = card.x + 'px'; el.style.top = card.y + 'px'; }
      }
      if (typeof KanvazAnnotate !== 'undefined') KanvazAnnotate.resize(id, Math.round(card.w), Math.round(card.h));
      var meta = el ? el.querySelector('.card-bar-meta') : null;
      if (meta && img) meta.textContent = (card.type === 'gif' ? 'GIF · ' : 'Image · ') + cropMetaSize(img, card);
    }
    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
    return true;
  }

  /* ── GIF card ── */

  function buildGifCard(el, card) {
    var skeleton = document.createElement('div');
    skeleton.className = 'card-skeleton';
    el.appendChild(skeleton);

    var img = document.createElement('img');
    img.src = card.dataUrl;
    /* A GIF is clickable (pause and resume), so unlike other pictures it has no pointer-events:none,
       and the browser would start a native image drag when you move the card. That drag ended as a
       dropped file with no path (E003). No card picture may be dragged natively. */
    img.draggable = false;
    img.style.cssText = '-webkit-user-drag:none;user-select:none;display:block;width:100%;height:calc(100% - 24px);object-fit:cover;cursor:pointer;filter:' + getFilterCss(card) + ';';
    applyCropToImg(img, card);
    img.title = 'Click to pause / resume';
    img._origSrc = card.dataUrl;
    img._paused = false;

    img.onload = function() {
      if (!img._paused) img._t0 = performance.now();
      removeSkeleton(el);
      /* GIFs don't have any loop-duration data available anywhere in
         this codebase to show truthfully, a <img>'s naturalWidth/
         Height IS available for a GIF exactly like a static image, so
         that's what's shown here rather than fabricating a duration
         field with no real data behind it. */
      var meta = el.querySelector('.card-bar-meta');
      if (meta) meta.textContent = 'GIF · ' + cropMetaSize(img, card);
    };
    img.onerror = function() {
      removeSkeleton(el);
      img.style.display = 'none';
      showMediaError(el, card);
    };

    el.appendChild(img);

    /* Pause/resume toggle button — same action as clicking the image,
       just also reachable without hovering the exact frame. */
    var toggleBtn = document.createElement('button');
    toggleBtn.className = 'gif-toggle-btn';
    toggleBtn.innerHTML = PAUSE_ICON;
    toggleBtn.title = 'Play/Pause';
    el.appendChild(toggleBtn);

    /* Pause overlay — shown centered while paused, fades out on resume */
    var overlay = document.createElement('div');
    overlay.className = 'gif-pause-overlay';
    overlay.innerHTML = PLAY_ICON;
    el.appendChild(overlay);

    buildAnnotationDot(el, card);
  }

  /* ── Video card ── */

  function buildVideoCard(el, card) {
    var skeleton = document.createElement('div');
    skeleton.className = 'card-skeleton';
    el.appendChild(skeleton);

    var spinner = document.createElement('div');
    spinner.className = 'card-spinner';
    el.appendChild(spinner);

    var vid = document.createElement('video');
    vid.preload = 'auto';
    /* Defaults to muted (autoplay-friendly, no surprise audio on drop),
       but respects a previously-saved mute/unmute choice. */
    vid.muted = (card.muted !== undefined) ? card.muted : true;
    vid.loop = true;
    vid.playsInline = true;
    /* Height set by CSS (.card-video > video) using container-query-aware calc */
    vid.style.cssText = 'display:block;width:100%;object-fit:cover;pointer-events:none;filter:' + getFilterCss(card) + ';';

    /* Scrub bar — built before vid.src so we can reference it in handlers */
    var scrub = document.createElement('div');
    scrub.className = 'video-scrub';

    /* Play/pause button */
    var playBtn = document.createElement('button');
    playBtn.className = 'media-play-btn';
    playBtn.style.cssText = 'background:none;border:none;cursor:pointer;color:var(--color-text-2);padding:0;display:flex;align-items:center;';
    playBtn.innerHTML = PLAY_ICON; /* starts as play — video plays on loadeddata */
    playBtn.title = 'Play/Pause';

    /* Always-visible thin progress line — sits right above the card
       bar, unlike the full scrub UI (which only shows on hover). */
    var progressLine = document.createElement('div');
    progressLine.className = 'video-progress-line';
    var progressFill = document.createElement('div');
    progressFill.className = 'video-progress-fill';
    progressLine.appendChild(progressFill);

    /* Error handler — themed broken-media state, same as image/GIF */
    vid.onerror = function() {
      clearLoadingState(el);
      vid.style.display = 'none';
      scrub.style.display = 'none';
      progressLine.style.display = 'none';
      /* BUG fix: video data is embedded as a base64 data URL (see
         README — media never re-reads from disk after import), so
         "the file moved" can't be why this fired. MEDIA_ERR_SRC_NOT_
         SUPPORTED means Chromium just can't decode this codec/
         container — almost always MKV or AVI (documented Known
         Limitation). Say that plainly instead of showing the generic
         "Missing media" state, which wrongly implies Relink can fix it
         by pointing at the exact same unsupported file again. */
      var reason = null;
      if (vid.error && vid.error.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
        reason = 'Format not supported, try re-exporting as MP4 (H.264) or WebM.';
      }
      showMediaError(el, card, reason);
    };
    /* Only play after data is loaded — prevents corrupt partial display */
    vid.onloadeddata = function() {
      clearLoadingState(el);
      vid.playbackRate = card.playbackRate || 1;
      /* Bug fix: same benign-rejection risk as toggleVideoPlay() above
         — autoplaying immediately on load races especially easily with
         a user who's already clicked pause/deleted the card before the
         browser finishes starting it. */
      var playResult = vid.play();
      if (playResult && playResult.catch) {
        playResult.catch(function(e) {
          if (e && e.name !== 'AbortError') console.warn('[Kanvaz] media autoplay failed:', e.message);
        });
      }
      playBtn.innerHTML = PAUSE_ICON;
    };

    vid.onloadedmetadata = function() {
      var meta = el.querySelector('.card-bar-meta');
      if (meta && vid.duration) meta.textContent = 'Video · ' + KanvazMedia.formatTime(vid.duration);
    };

    vid.src = card.dataUrl;
    el.appendChild(vid);
    el.appendChild(progressLine);

    /* Scrub track */
    var track = document.createElement('div');
    track.className = 'scrub-bar';
    var fill = document.createElement('div');
    fill.className = 'scrub-fill';
    fill.style.width = '0%';
    track.appendChild(fill);
    var thumb = document.createElement('div');
    thumb.className = 'scrub-thumb';
    thumb.style.left = '0%';
    track.appendChild(thumb);

    /* Time display */
    var timeEl = document.createElement('span');
    timeEl.className = 'scrub-time';
    timeEl.textContent = '0:00';

    /* Mute button — icon/color reflects vid.muted's actual starting
       state above (default muted, or a restored unmuted preference)
       rather than always assuming muted. */
    var muteBtn = document.createElement('button');
    muteBtn.className = 'media-mute-btn';
    muteBtn.style.cssText = 'background:none;border:none;cursor:pointer;color:' +
      (vid.muted ? 'var(--color-text-3)' : 'var(--color-accent)') + ';padding:0;display:flex;align-items:center;';
    muteBtn.innerHTML = vid.muted ? MUTED_ICON : MUTE_ICON;
    muteBtn.title = 'Toggle mute';

    var volumeSlider = buildVolumeSlider(vid, card);

    /* v8.x polish — expand to real browser fullscreen. requestFullscreen()
       on the <video> element itself (not the card) gives native
       fullscreen video chrome (play/pause/volume/seek) for free, rather
       than simulating a fullscreen view with custom CSS — the simpler,
       more robust choice, and consistent with how every other browser-
       based video player already does this. */
    var expandBtn = document.createElement('button');
    expandBtn.className = 'media-play-btn';
    expandBtn.style.cssText = 'background:none;border:none;cursor:pointer;color:var(--color-text-2);padding:0;display:flex;align-items:center;';
    expandBtn.innerHTML = EXPAND_ICON;
    expandBtn.title = 'Fullscreen';
    expandBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (vid.requestFullscreen) vid.requestFullscreen();
    });
    expandBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });

    scrub.appendChild(playBtn);
    scrub.appendChild(track);
    scrub.appendChild(timeEl);
    scrub.appendChild(muteBtn);
    scrub.appendChild(volumeSlider);
    scrub.appendChild(expandBtn);
    el.appendChild(scrub);

    /* Update scrub on timeupdate — intrinsic to this video element,
       recreated and discarded together with it, not part of the
       delegation refactor. */
    vid.addEventListener('timeupdate', function() {
      if (!vid.duration) return;
      var pct = (vid.currentTime / vid.duration) * 100;
      fill.style.width = pct + '%';
      thumb.style.left = pct + '%';
      progressFill.style.width = pct + '%';
      timeEl.textContent = KanvazMedia.formatTime(vid.currentTime) + ' / ' + KanvazMedia.formatTime(vid.duration);
    });

    buildAnnotationDot(el, card);
  }

  /* v6.x — frame-stepping + onion-skin (ArtDeck-inspired analysis
     tools), moved out of the card's own scrub bar into the Properties
     panel (direct feedback: nine controls in one hover strip was
     unusable). Frame duration is a fixed 1/30s approximation, not true
     frame-boundary detection — HTML5 <video> has no reliable way to
     query a container's real frame rate or seek to an exact frame
     index, a disclosed, deliberate approximation, good for "step
     through and check spacing/timing," not frame-accurate on
     variable-frame-rate footage. Every function looks the live card
     up by id each call (same pattern as properties.js's getMediaEl)
     rather than closing over one render pass's elements, so a card
     re-render never leaves these pointing at a detached <video>. */
  var FRAME_DURATION = 1 / 30;

  function getVideoElFor(id) {
    var el = document.getElementById(id);
    return el ? el.querySelector('video') : null;
  }

  function ensureOnionCanvasFor(id) {
    var el = document.getElementById(id);
    if (!el) return null;
    var canvas = el.querySelector('.video-onion-canvas');
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.className = 'video-onion-canvas';
    canvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;';
    var progressLine = el.querySelector('.video-progress-line');
    if (progressLine) el.insertBefore(canvas, progressLine); else el.appendChild(canvas);
    return canvas;
  }

  function captureOnionGhostFor(id) {
    var vid = getVideoElFor(id);
    if (!vid || !vid.videoWidth) return; /* nothing decoded yet to ghost */
    var canvas = ensureOnionCanvasFor(id);
    if (!canvas) return;
    canvas.width  = vid.clientWidth;
    canvas.height = vid.clientHeight;
    var octx = canvas.getContext('2d');
    octx.clearRect(0, 0, canvas.width, canvas.height);
    octx.globalAlpha = 0.4;
    octx.drawImage(vid, 0, 0, canvas.width, canvas.height);
  }

  function stepVideoFrame(id, dir) {
    var vid = getVideoElFor(id);
    if (!vid || !vid.duration) return;
    vid.pause();
    var el = document.getElementById(id);
    var playBtn = el ? el.querySelector('.video-scrub .media-play-btn') : null;
    if (playBtn) playBtn.innerHTML = PLAY_ICON;
    if (videoOnionState[id]) captureOnionGhostFor(id);
    vid.currentTime = Math.max(0, Math.min(vid.duration, vid.currentTime + dir * FRAME_DURATION));
  }

  function toggleOnionSkin(id) {
    videoOnionState[id] = !videoOnionState[id];
    if (!videoOnionState[id]) {
      var el = document.getElementById(id);
      var canvas = el ? el.querySelector('.video-onion-canvas') : null;
      if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    }
    return videoOnionState[id];
  }

  function isOnionSkinOn(id) {
    return !!videoOnionState[id];
  }

  /* Playback speed picker — same floating-panel pattern as the opacity
     picker, reached from the "Playback speed" context menu item. */
  function showSpeedPicker(id, x, y) {
    var existing = document.getElementById('speed-picker');
    if (existing) existing.parentNode.removeChild(existing);

    var card = cards[id];
    if (!card) return;
    var el = document.getElementById(id);
    var vid = el ? el.querySelector('video') : null;
    if (!vid) return;

    var current = card.playbackRate || 1;

    var picker = document.createElement('div');
    picker.id = 'speed-picker';
    picker.style.cssText = [
      'position:fixed',
      'left:' + x + 'px',
      'top:' + y + 'px',
      'background:var(--color-surface)',
      'border:1px solid var(--color-border-2)',
      'border-radius:8px',
      'padding:6px',
      'z-index:20001',
      'box-shadow:0 8px 24px rgba(0,0,0,0.6)',
      'display:flex',
      'gap:4px'
    ].join(';');

    var speeds = [0.5, 1, 2];
    for (var i = 0; i < speeds.length; i++) {
      (function(speed) {
        var btn = document.createElement('button');
        btn.className = 'speed-picker-btn' + (speed === current ? ' active' : '');
        btn.textContent = speed + '×';
        btn.addEventListener('click', function(e) {
          e.stopPropagation();
          card.playbackRate = speed;
          vid.playbackRate = speed;
          KanvazApp.markDirty();
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
          if (picker.parentNode) picker.parentNode.removeChild(picker);
        });
        picker.appendChild(btn);
      })(speeds[i]);
    }

    document.body.appendChild(picker);

    setTimeout(function() {
      document.addEventListener('mousedown', function closePicker(e) {
        if (!picker.contains(e.target)) {
          if (picker.parentNode) picker.parentNode.removeChild(picker);
          document.removeEventListener('mousedown', closePicker);
        }
      });
    }, 50);
  }

  /* ── Audio card ── */

  function buildAudioCard(el, card) {
    /* Icon area — fills the card above the scrub bar + card bar.
       Height set by CSS (.audio-icon-area) using container-query-aware calc */
    var iconArea = document.createElement('div');
    iconArea.className = 'audio-icon-area';
    iconArea.innerHTML = [
      '<div class="audio-waveform"></div>',
      '<svg class="audio-icon-svg" viewBox="0 0 36 36" fill="none">',
        '<path d="M13 24V9.6L27 6v14.4" stroke="var(--color-accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        '<circle cx="9" cy="24" r="4" stroke="var(--color-accent)" stroke-width="2"/>',
        '<circle cx="23" cy="20.4" r="4" stroke="var(--color-accent)" stroke-width="2"/>',
      '</svg>'
    ].join('');
    el.appendChild(iconArea);

    /* Best-effort — silently leaves the waveform empty if decoding
       fails, playback via <audio> below is unaffected either way. */
    generateWaveform(card.dataUrl, function(peaks) {
      if (!peaks) return;
      var wf = iconArea.querySelector('.audio-waveform');
      if (!wf) return;
      var bars = '';
      for (var i = 0; i < peaks.length; i++) {
        var h = Math.max(8, Math.round(peaks[i] * 100));
        bars += '<span style="height:' + h + '%"></span>';
      }
      wf.innerHTML = bars;
    });

    /* Audio element — hidden, playback only. Not autoplayed by default
       (multiple audio cards autoplaying at once would be unpleasant).
       Loop is opt-in via the scrub bar toggle, off by default. */
    var aud = document.createElement('audio');
    aud.src = card.dataUrl;
    aud.preload = 'metadata';
    aud.loop = !!card.audioLoop;
    /* Defaults to unmuted (audio cards are explicitly about hearing the
       sound), but respects a previously-saved mute/unmute choice —
       same shared toggleVideoMute() persists this for both card types. */
    aud.muted = (card.muted !== undefined) ? card.muted : false;
    aud.style.display = 'none';
    el.appendChild(aud);

    /* Pulse the icon while playing, stop when paused/ended */
    aud.addEventListener('play',  function() { el.classList.add('audio-playing'); });
    aud.addEventListener('pause', function() { el.classList.remove('audio-playing'); });

    aud.addEventListener('loadedmetadata', function() {
      var meta = el.querySelector('.card-bar-meta');
      if (meta && aud.duration) meta.textContent = 'Audio · ' + KanvazMedia.formatTime(aud.duration);
    });

    /* Scrub bar — always visible (no preview frame to hover-reveal it) */
    var scrub = document.createElement('div');
    scrub.className = 'audio-scrub';

    var playBtn = document.createElement('button');
    playBtn.className = 'media-play-btn';
    playBtn.style.cssText = 'background:none;border:none;cursor:pointer;color:var(--color-text-2);padding:0;display:flex;align-items:center;';
    playBtn.innerHTML = PLAY_ICON; /* audio does not autoplay */
    playBtn.title = 'Play/Pause';

    var track = document.createElement('div');
    track.className = 'scrub-bar';
    var fill = document.createElement('div');
    fill.className = 'scrub-fill';
    fill.style.width = '0%';
    track.appendChild(fill);
    var thumb = document.createElement('div');
    thumb.className = 'scrub-thumb';
    thumb.style.left = '0%';
    track.appendChild(thumb);

    var timeEl = document.createElement('span');
    timeEl.className = 'scrub-time';
    timeEl.textContent = '0:00';

    var muteBtn = document.createElement('button');
    muteBtn.className = 'media-mute-btn';
    muteBtn.style.cssText = 'background:none;border:none;cursor:pointer;color:' +
      (aud.muted ? 'var(--color-text-3)' : 'var(--color-accent)') + ';padding:0;display:flex;align-items:center;';
    muteBtn.innerHTML = aud.muted ? MUTED_ICON : MUTE_ICON;
    muteBtn.title = 'Toggle mute';

    var loopBtn = document.createElement('button');
    loopBtn.className = 'media-loop-btn' + (aud.loop ? ' active' : '');
    loopBtn.style.cssText = 'background:none;border:none;cursor:pointer;color:var(--color-text-3);padding:0;display:flex;align-items:center;';
    loopBtn.innerHTML = LOOP_ICON;
    loopBtn.title = 'Loop';

    var volumeSlider = buildVolumeSlider(aud, card);

    scrub.appendChild(playBtn);
    scrub.appendChild(track);
    scrub.appendChild(timeEl);
    scrub.appendChild(muteBtn);
    scrub.appendChild(volumeSlider);
    scrub.appendChild(loopBtn);
    el.appendChild(scrub);

    aud.addEventListener('timeupdate', function() {
      if (!aud.duration) return;
      var pct = (aud.currentTime / aud.duration) * 100;
      fill.style.width = pct + '%';
      thumb.style.left = pct + '%';
      timeEl.textContent = KanvazMedia.formatTime(aud.currentTime) + ' / ' + KanvazMedia.formatTime(aud.duration);
    });

    /* Reset to play icon when playback ends naturally (not looped) */
    aud.addEventListener('ended', function() {
      playBtn.innerHTML = PLAY_ICON;
    });
  }

  /* ── Note card ── */

  /* v5.2.0 — deliberately small: escape first, then a handful of
     line/inline substitutions. Not a spec-complete Markdown parser (no
     nested emphasis, no tables, no reference links) — this is a quick
     "make my note readable" preview, not a document authoring tool, and
     a bigger dependency for that is not worth pulling in. Escaping HTML
     first is what makes this safe to render via innerHTML: a note
     containing "<img onerror=...>" becomes inert text, never a live tag,
     before any markdown substitution ever sees it. */
  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function noteMarkdownToHtml(text) {
    var lines = escapeHtml(text || '').split('\n');
    var html = '';
    var inList = false;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var heading = /^(#{1,3})\s+(.*)$/.exec(line);
      var listItem = /^[-*]\s+(.*)$/.exec(line);

      if (listItem) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += '<li>' + inlineMarkdown(listItem[1]) + '</li>';
        continue;
      }
      if (inList) { html += '</ul>'; inList = false; }

      if (heading) {
        var level = heading[1].length + 2; /* h3..h5 — a note is a small card, not a document */
        html += '<h' + level + '>' + inlineMarkdown(heading[2]) + '</h' + level + '>';
      } else if (line.trim() === '') {
        html += '<br>';
      } else {
        html += '<p>' + inlineMarkdown(line) + '</p>';
      }
    }
    if (inList) html += '</ul>';
    return html;
  }

  function inlineMarkdown(s) {
    return s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*(?!\*)(.+?)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/`(.+?)`/g, '<code>$1</code>')
      .replace(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }

  /* ── Rich text for notes and text cards (9.9.2, issue 41) ──
     The textarea stays the default and the way every older board reads. A small "Aa" button switches a card to Rich:
     the words become a cleaned HTML fragment in card.rich (see rich-text.js), the plain words stay in card.text, and
     the floating format bar appears while you edit. Switching back keeps the plain words. */
  function attachRichMode(el, card, ta, opts) {
    if (typeof KanvazRichText === 'undefined') return;
    var rich = document.createElement('div');
    rich.className = opts.cls + ' rich-body';
    rich.spellcheck = false;
    rich.style.cssText = 'width:100%;height:100%;' + (opts.pad || '') + (opts.size ? 'font-size:' + opts.size() + 'px;' : '') + (card.textColor ? 'color:' + card.textColor + ';' : '');
    rich.setAttribute('role', 'textbox'); rich.setAttribute('aria-multiline', 'true'); rich.setAttribute('aria-label', opts.label);
    var handle = null;
    function syncEmpty() { rich.classList.toggle('is-empty', !(rich.textContent || '').replace(/​/g, '').trim()); }
    rich.setAttribute('data-ph', opts.label === 'Note' ? 'Note' : 'Text');
    function mount() {
      if (typeof card.rich !== 'string') card.rich = KanvazRichText.fromPlain(card.text || '');
      rich.innerHTML = KanvazRichText.sanitize(card.rich || '') || '<div><br></div>';
      rich.contentEditable = opts.dblclick ? 'false' : 'true';
      ta.style.display = 'none';
      rich.style.display = '';
      el.classList.add('is-rich');
      syncEmpty();
      if (!handle) {
        var atFocus = card.rich;
        rich.addEventListener('focus', function() { atFocus = card.rich; });
        rich.addEventListener('input', syncEmpty);
        handle = KanvazRichText.attach(el, rich, card, {
          onChange: function() { KanvazApp.markDirty(); if (opts.onText) opts.onText(card); },
          onBlur: function() { if (opts.dblclick) rich.contentEditable = 'false'; if (card.rich !== atFocus) { atFocus = card.rich; KanvazHistory.push(); emitCardEvent('cardUpdate', card); } }
        });
        /* Double-click a word to edit and to see the formatting bar at once (Krita, Figma and Photoshop do the same). */
        if (opts.dblclick) rich.addEventListener('dblclick', function(e) {
          e.stopPropagation();
          rich.contentEditable = 'true'; rich.focus();
          KanvazRichText.selectWordAt(rich, e.clientX, e.clientY);
          if (handle && handle.place) handle.place();
        });
      }
    }
    el.appendChild(rich);
    mount();
  }

  function buildNoteCard(el, card) {
    var accent = document.createElement('div');
    accent.className = 'note-accent-bar';
    el.appendChild(accent);

    var ta = document.createElement('textarea');
    ta.className = 'note-body';
    ta.placeholder = 'Note';
    ta.value = card.text || '';
    ta.style.cssText = 'width:100%;height:100%;padding-bottom:28px;';

    ta.addEventListener('input', function() {
      card.text = ta.value;
      KanvazApp.markDirty();

      var count = ta.value.length;
      var countEl = el.querySelector('.card-bar-meta');
      if (countEl) countEl.textContent = count + (count === 1 ? ' char' : ' chars');

      /* Live preview of the note text as the card bar "filename",
         falling back to the card's actual name once emptied again. */
      var nameEl = el.querySelector('.card-bar-title');
      if (nameEl) {
        var preview2 = ta.value.trim();
        nameEl.textContent = preview2
          ? (preview2.length > 20 ? preview2.slice(0, 20) + '…' : preview2)
          : (card.name || 'Note');
      }
    });

    /* Push an undo step only when the text actually changed. Every blur
       used to push, so clicking into a note and back out left an identical
       extra step and the first Ctrl+Z appeared to do nothing. */
    var noteTextAtFocus = ta.value;
    ta.addEventListener('focus', function() { noteTextAtFocus = ta.value; });
    ta.addEventListener('blur', function() {
      if (ta.value === noteTextAtFocus) return;
      noteTextAtFocus = ta.value;
      KanvazHistory.push();
      emitCardEvent('cardUpdate', card);
    });

    el.appendChild(ta);
    attachRichMode(el, card, ta, { cls: 'note-body', label: 'Note', pad: 'padding-bottom:28px;', onText: function(c) {
      var countEl = el.querySelector('.card-bar-meta'); if (countEl) countEl.textContent = (c.text || '').length + ((c.text || '').length === 1 ? ' char' : ' chars');
    } });
  }

  /* ── Bare text label ── */

  var TEXT_FONT_SIZE_MIN = 10, TEXT_FONT_SIZE_MAX = 400, TEXT_FONT_SIZE_DEFAULT = 22;

  function buildTextCard(el, card) {
    var ta = document.createElement('textarea');
    ta.className = 'text-body';
    ta.placeholder = 'Text';
    ta.value = card.text || '';
    /* 9.5.2 — font-size and text color, direct request. Applied as inline
       overrides on top of .text-body's own CSS defaults (22px, currentColor
       via var(--color-text)) so an unset card renders pixel-identical to
       before this feature existed. */
    var fs = (typeof card.fontSize === 'number' && isFinite(card.fontSize))
      ? Math.max(TEXT_FONT_SIZE_MIN, Math.min(TEXT_FONT_SIZE_MAX, card.fontSize)) : TEXT_FONT_SIZE_DEFAULT;
    ta.style.cssText = 'width:100%;height:100%;font-size:' + fs + 'px;' + (card.textColor ? 'color:' + card.textColor + ';' : '');

    /* Real bug found via live user audit: this textarea covers 100% of
       the card (no card-bar footer for type 'text', see the comment
       on this file's world mousedown handler), so leaving it always
       directly editable meant the card had literally no surface a
       click-drag could grab; every click hit the "inputs receive focus
       normally, skip drag" rule. Fixed with the same double-click-to-edit
       convention this codebase already uses for renaming (Layers panel
       rows, card-bar titles): readonly by default so a plain click+
       drag moves the card like any other type, real editing only after
       an explicit double-click. */
    ta.readOnly = true;
    if (card.frame) { el.classList.add('card-frame'); ta.placeholder = 'Frame name'; }

    /* Mini floating toolbar (font-size stepper + color swatch), shown only
       while actively editing this card's text, direct request, decided
       as "whatever's best and handy": full controls live in Properties
       (see renderTextSection there) for when the card isn't selected/
       being typed in, but a quick in-place control avoids having to leave
       the canvas mid-edit for the two most common tweaks. */
    var miniBar = document.createElement('div');
    miniBar.className = 'text-mini-toolbar';
    var sizeDown = document.createElement('button');
    sizeDown.type = 'button'; sizeDown.textContent = 'A−'; sizeDown.title = 'Smaller text';
    var sizeUp = document.createElement('button');
    sizeUp.type = 'button'; sizeUp.textContent = 'A+'; sizeUp.title = 'Larger text';
    var colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.title = 'Text color';
    colorInput.value = card.textColor || '#dcdce8';
    function applyFontSize(v) {
      var clamped = Math.max(TEXT_FONT_SIZE_MIN, Math.min(TEXT_FONT_SIZE_MAX, v));
      card.fontSize = clamped;
      ta.style.fontSize = clamped + 'px';
      KanvazApp.markDirty();
      KanvazHistory.push();
    }
    sizeDown.addEventListener('mousedown', function(e) { e.preventDefault(); });
    sizeUp.addEventListener('mousedown', function(e) { e.preventDefault(); });
    sizeDown.addEventListener('click', function() { applyFontSize((card.fontSize || TEXT_FONT_SIZE_DEFAULT) - 2); });
    sizeUp.addEventListener('click', function() { applyFontSize((card.fontSize || TEXT_FONT_SIZE_DEFAULT) + 2); });
    colorInput.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    colorInput.addEventListener('input', function() {
      card.textColor = colorInput.value;
      ta.style.color = colorInput.value;
      KanvazApp.markDirty();
    });
    colorInput.addEventListener('change', function() { KanvazHistory.push(); });
    miniBar.appendChild(sizeDown);
    miniBar.appendChild(sizeUp);
    miniBar.appendChild(colorInput);
    el.appendChild(miniBar);

    ta.addEventListener('dblclick', function(e) {
      e.stopPropagation();
      ta.readOnly = false;
      ta.focus();
      miniBar.classList.add('visible');
    });

    ta.addEventListener('input', function() {
      card.text = ta.value;
      KanvazApp.markDirty();
    });
    /* A frame label is one line: Enter saves it, Escape puts the old name back. */
    if (card.frame) {
      var frameNameAtFocus = ta.value;
      ta.addEventListener('focus', function() { frameNameAtFocus = ta.value; });
      ta.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') { e.preventDefault(); ta.blur(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ta.value = frameNameAtFocus; card.text = frameNameAtFocus; ta.blur(); }
      });
    }

    var labelTextAtFocus = ta.value;
    ta.addEventListener('focus', function() { labelTextAtFocus = ta.value; });
    ta.addEventListener('blur', function() {
      ta.readOnly = true;
      /* Delay hiding by one tick so a click on the mini toolbar's own
         color/size buttons (which steal focus from the textarea) doesn't
         immediately hide the very control being clicked. */
      setTimeout(function() {
        if (document.activeElement !== colorInput) miniBar.classList.remove('visible');
      }, 0);
      if (ta.value === labelTextAtFocus) return; /* nothing changed, no undo step */
      labelTextAtFocus = ta.value;
      KanvazHistory.push();
      emitCardEvent('cardUpdate', card);
    });

    el.appendChild(ta);
    if (!card.frame) attachRichMode(el, card, ta, { cls: 'text-body', label: 'Text', dblclick: true, size: function() { return (typeof card.fontSize === 'number' && isFinite(card.fontSize)) ? Math.max(TEXT_FONT_SIZE_MIN, Math.min(TEXT_FONT_SIZE_MAX, card.fontSize)) : TEXT_FONT_SIZE_DEFAULT; } });
  }

  /* ── Color swatch card ── */

  /* relLuminance/contrastRatio (WCAG 2) also moved to
     cards-color-utils.js — called below as KanvazCardsColorUtils.X. */
  function fillContrastChip(chip, word, ratio) {
    var grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA large text only' : 'fails WCAG';
    chip.textContent = '';
    var aa = document.createElement('span');
    aa.className = 'contrast-aa';
    aa.textContent = 'Aa';
    var num = document.createElement('span');
    num.className = 'contrast-num';
    num.textContent = (Math.round(ratio * 10) / 10).toFixed(1);
    chip.appendChild(aa);
    chip.appendChild(num);
    chip.classList.toggle('contrast-fail', ratio < 3);
    chip.title = word + ' text on this colour: ' + (Math.round(ratio * 10) / 10) + ':1 (' + grade + ')';
  }

  function buildColorCard(el, card) {
    var hex = card.color || '#9D7FFF';
    var format = card.colorFormat || 'hex'; /* 'hex' | 'rgb' | 'hsl' */

    var swatch = document.createElement('div');
    swatch.className = 'color-swatch';
    swatch.style.background = hex;

    /* Contrast checker — white and black "Aa" samples with their real WCAG
       contrast ratio against this colour, so text-on-swatch legibility is a
       number, not a guess. It used to be two unlabelled samples at 30% opacity
       that looked like leftover UI. Updated by applyColorVisual(). */
    var contrast = document.createElement('div');
    contrast.className = 'color-contrast';
    var cWhite = document.createElement('span');
    cWhite.className = 'contrast-white';
    var cBlack = document.createElement('span');
    cBlack.className = 'contrast-black';
    contrast.appendChild(cWhite);
    contrast.appendChild(cBlack);
    swatch.appendChild(contrast);
    function paintContrast(color) {
      var w = KanvazCardsColorUtils.contrastRatio(color, '#ffffff'), b = KanvazCardsColorUtils.contrastRatio(color, '#000000');
      fillContrastChip(cWhite, 'White', w);
      fillContrastChip(cBlack, 'Black', b);
    }
    paintContrast(hex);

    var labelRow = document.createElement('div');
    labelRow.className = 'color-label-row';

    var label = document.createElement('div');
    label.className = 'color-label';
    label.title = 'Click to switch hex / rgb / hsl';
    label.textContent = KanvazCardsColorUtils.formatColorString(hex, format);

    var copyBtn = document.createElement('button');
    copyBtn.className = 'color-copy-btn';
    copyBtn.title = 'Copy hex to clipboard';
    copyBtn.innerHTML = COPY_ICON;

    /* Click the label to cycle display format — hex ↔ rgb ↔ hsl */
    label.addEventListener('click', function(e) {
      if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
      e.stopPropagation();
      format = (format === 'hex') ? 'rgb' : (format === 'rgb' ? 'hsl' : 'hex');
      card.colorFormat = format;
      label.textContent = KanvazCardsColorUtils.formatColorString(hex, format);
      KanvazApp.markDirty();
    });

    /* v5.2.0 — palette mode: a small strip of saved swatches per card,
       so a color card can hold "this project's palette" instead of just
       one color. Shared with the native-picker flow below so clicking a
       palette chip and dragging the OS color picker commit the exact
       same way (dirty/history/event/bar-badge all in one place). */
    function applyColorVisual(newColor) {
      hex = newColor;
      swatch.style.background = newColor;
      paintContrast(newColor);
      label.textContent = KanvazCardsColorUtils.formatColorString(hex, format);
      var barName = el.querySelector('.card-bar-title');
      if (barName) barName.textContent = newColor;
      var barSwatch = el.querySelector('.card-bar-color-swatch');
      if (barSwatch) barSwatch.style.background = newColor;
    }

    function commitColorChange(newColor) {
      card.color = newColor;
      card.name  = newColor;
      applyColorVisual(newColor);
      KanvazApp.markDirty();
      KanvazHistory.push();
      emitCardEvent('cardUpdate', card);
    }

    var paletteStrip = document.createElement('div');
    paletteStrip.className = 'color-palette-strip';
    paletteStrip.addEventListener('mousedown', function(e) { e.stopPropagation(); });

    function renderPalette() {
      paletteStrip.innerHTML = '';
      var palette = card.palette || [];
      for (var i = 0; i < palette.length; i++) {
        (function(swatchHex, idx) {
          var chip = document.createElement('div');
          chip.className = 'color-palette-chip';
          chip.style.background = swatchHex;
          chip.title = swatchHex.toUpperCase() + ': click to use, right-click to remove';
          chip.addEventListener('click', function(e) {
            e.stopPropagation();
            if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
            commitColorChange(swatchHex);
          });
          chip.addEventListener('contextmenu', function(e) {
            e.preventDefault();
            e.stopPropagation();
            card.palette.splice(idx, 1);
            renderPalette();
            KanvazApp.markDirty();
            KanvazHistory.push();
            emitCardEvent('cardUpdate', card);
          });
          paletteStrip.appendChild(chip);
        })(palette[i], i);
      }

      var addBtn = document.createElement('button');
      addBtn.className = 'color-palette-add';
      addBtn.title = "Save this card's current color to its palette";
      addBtn.textContent = '+';
      addBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
        if (!card.palette) card.palette = [];
        if (card.palette.indexOf(hex) === -1) {
          card.palette.push(hex);
          renderPalette();
          KanvazApp.markDirty();
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
        }
      });
      paletteStrip.appendChild(addBtn);
    }
    renderPalette();

    /* Copy button always copies the hex value, regardless of what
       format is currently displayed — hex is the portable/pasteable one. */
    copyBtn.addEventListener('click', function(e) {
      if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
      e.stopPropagation();
      var toCopy = hex.toUpperCase();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(toCopy).then(function() {
          if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Copied ' + toCopy, 'success');
        }).catch(function() {
          if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not copy to clipboard', 'error');
        });
      }
    });

    labelRow.appendChild(label);
    labelRow.appendChild(copyBtn);

    /* Click swatch → open Kanvaz's own color picker (colorpicker.js),
       replacing the native OS/Chromium dialog this used to open via a
       hidden <input type="color"> proxy, same on-screen anchoring
       problem class the annotation and 3D-card pickers had, solved
       once for all three by not depending on a native popup at all. */
    swatch.addEventListener('click', function(e) {
      if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
      e.stopPropagation();
      var swatchRect = swatch.getBoundingClientRect();
      KanvazColorPicker.open(swatchRect.right + 8, swatchRect.top, hex, {
        onChange: function(newColor) {
          card.color = newColor;
          card.name  = newColor;
          applyColorVisual(newColor);
          KanvazApp.markDirty();
        },
        onCommit: function() {
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
        }
      });
    });

    el.appendChild(swatch);
    el.appendChild(labelRow);
    el.appendChild(paletteStrip);
  }

  /* ── URL reference card ── */

  var LINK_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9.5a3 3 0 0 0 4.24 0l2-2a3 3 0 0 0-4.24-4.24l-1 1"/><path d="M9.5 6.5a3 3 0 0 0-4.24 0l-2 2a3 3 0 0 0 4.24 4.24l1-1"/></svg>';
  var OPEN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
  var PREVIEW_ICON = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M1 7s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4z"/><circle cx="7" cy="7" r="1.6"/></svg>';

  /* v5.0.0 — the one deliberate exception to "Kanvaz makes zero background
     network calls" (see SECURITY.md), and it's still opt-in per card, not
     silent: the fetch only ever happens when the user clicks the preview
     button below, never on paste/type/load. A previously-fetched preview
     is stored on the card (card.urlPreview) and re-rendered from that
     saved data on every future load — no re-fetch, no live remote <img>
     reference that could phone home again just by opening the board. */
  function buildUrlCard(el, card) {
    var accent = document.createElement('div');
    accent.className = 'url-accent-bar';
    accent.innerHTML = LINK_ICON;
    el.appendChild(accent);

    var body = document.createElement('div');
    body.className = 'url-body';

    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'url-input';
    input.placeholder = 'https://…';
    input.value = card.url || '';
    input.spellcheck = false;

    var openBtn = document.createElement('button');
    openBtn.className = 'url-open-btn';
    openBtn.innerHTML = OPEN_ICON;
    openBtn.title = 'Open in your default browser';

    var previewBtn = document.createElement('button');
    previewBtn.className = 'url-open-btn';
    previewBtn.innerHTML = PREVIEW_ICON;
    previewBtn.title = 'Fetch a title/thumbnail preview from this link (one-time network request)';

    var previewArea = document.createElement('div');
    previewArea.className = 'url-preview';

    function renderPreview() {
      var p = card.urlPreview;
      if (!p || (!p.title && !p.image)) {
        previewArea.style.display = 'none';
        el.classList.remove('has-preview');
        previewArea.innerHTML = '';
        return;
      }
      el.classList.add('has-preview');
      previewArea.style.display = '';
      previewArea.innerHTML = '';
      if (p.image) {
        var img = document.createElement('img');
        img.className = 'url-preview-thumb';
        img.src = p.image;
        img.alt = '';
        previewArea.appendChild(img);
      }
      if (p.title) {
        var titleEl = document.createElement('div');
        titleEl.className = 'url-preview-title';
        titleEl.textContent = p.title;
        previewArea.appendChild(titleEl);
      }
    }

    function updateOpenState() {
      var has = !!(card.url && card.url.trim());
      openBtn.style.display    = has ? '' : 'none';
      previewBtn.style.display = has ? '' : 'none';
    }
    updateOpenState();
    renderPreview();

    function updateBarName() {
      var barName = el.querySelector('.card-bar-title');
      if (!barName) return;
      var v = (card.url || '').trim();
      barName.textContent = v
        ? (v.length > 28 ? v.slice(0, 28) + '…' : v)
        : (card.name || 'URL reference');
    }

    input.addEventListener('input', function() {
      card.url = input.value;
      KanvazApp.markDirty();
      updateOpenState();
      updateBarName();
    });

    input.addEventListener('blur', function() {
      if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
      KanvazHistory.push();
      emitCardEvent('cardUpdate', card);
    });

    /* mousedown on the input must not start a card drag — same pattern
       as tag inputs and other in-card text fields. */
    input.addEventListener('mousedown', function(e) { e.stopPropagation(); });

    openBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
      var raw = (card.url || '').trim();
      if (!raw) return;
      var target = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
      if (typeof KanvazUI !== 'undefined' && KanvazUI.confirmExternalLink) KanvazUI.confirmExternalLink(target);
      else KanvazBridge.openExternal(target);
    });
    openBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });

    previewBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
      var raw = (card.url || '').trim();
      if (!raw || previewBtn.disabled) return;
      previewBtn.disabled = true;
      previewBtn.classList.add('loading');
      KanvazBridge.fetchUrlPreview(raw).then(function(res) {
        previewBtn.disabled = false;
        previewBtn.classList.remove('loading');
        if (!res || !res.ok) {
          KanvazUI.toast((res && res.error) ? 'Preview failed: ' + res.error : 'Preview failed', 'error');
          return;
        }
        if (!res.title && !res.image) {
          KanvazUI.toast('No preview data found for this link');
          return;
        }
        card.urlPreview = { title: res.title || null, image: res.image || null };
        renderPreview();
        KanvazApp.markDirty();
        KanvazHistory.push();
        emitCardEvent('cardUpdate', card);
      }).catch(function(e) {
        previewBtn.disabled = false;
        previewBtn.classList.remove('loading');
        KanvazUI.toast('Preview failed: ' + e.message, 'error');
      });
    });
    previewBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });

    body.appendChild(input);
    body.appendChild(previewBtn);
    body.appendChild(openBtn);
    el.appendChild(body);
    el.appendChild(previewArea);
    updateBarName();
  }

  /* ── File reference card ── */

  var FOLDER_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7.5z"/></svg>';
  var CHANGE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>';

  /* v5.0.0 — a "file" card used to always show the same flat folder icon
     regardless of what it actually pointed at. A shared document-shaped
     base (page + folded corner) with a short extension-derived label
     stamped on it reads as a real per-type preview without needing a
     different SVG per format — same idea as a Finder/Explorer file icon.
     Purely local: derived from the path string only, no file read. */
  var FILE_ICON_BASE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  var FILE_EXT_GROUPS = {
    pdf:  ['pdf'],
    zip:  ['zip', 'rar', '7z', 'tar', 'gz'],
    doc:  ['doc', 'docx', 'rtf', 'odt'],
    xls:  ['xls', 'xlsx', 'csv', 'ods'],
    ppt:  ['ppt', 'pptx', 'odp'],
    code: ['js', 'ts', 'py', 'json', 'html', 'css', 'c', 'cpp', 'rs', 'go', 'java'],
    text: ['txt', 'md'],
    /* 9.2.0 — recognized-but-unsupported 3D pipeline formats (see
       openable-types.js's own comment on the same list): a real group
       label reads better than the generic "any short extension" fallback
       below, and keeps this consistent with how every other listed
       format's badge is a group name, not a bare extension. */
    zbrush:  ['ztl'],
    houdini: ['hip', 'hipnc'],
    maya:    ['ma', 'mb']
    /* .c4d deliberately has no entry here: the fallback below already
       prints "C4D" (a short, real-looking badge) for any <=4-char
       extension with no group match. A "cinema4d" entry would only make
       that badge worse, "CINEMA4D" instead of "C4D", for no benefit,
       unlike zbrush/houdini/maya above where the group name IS the
       better badge over the bare extension ("ZTL"/"HIP"/"MA" read as
       less real than "ZBRUSH"/"HOUDINI"/"MAYA"). */
  };

  function fileIconLabel(path) {
    var m = /\.([a-z0-9]+)$/i.exec((path || '').trim());
    var ext = m ? m[1].toLowerCase() : '';
    if (!ext) return null;
    for (var group in FILE_EXT_GROUPS) {
      if (FILE_EXT_GROUPS[group].indexOf(ext) !== -1) {
        return group === 'code' || group === 'text' ? ext.slice(0, 4).toUpperCase() : group.toUpperCase();
      }
    }
    return ext.length <= 4 ? ext.toUpperCase() : null;
  }

  /* v7.x — real scroll/zoom PDF preview, right inside the resizable
     file-reference card. Uses pdfjs-dist (Apache-2.0, Mozilla), vendored
     as two plain files in src/vendor/pdfjs/ rather than pulled in as an
     npm dependency electron-builder would bundle whole (the full
     package is ~35MB of locale/cmap/demo-viewer files this app never
     uses; the actual renderer needs just the two runtime files, ~1.7MB
     total — see THIRD_PARTY_NOTICES.md for the attribution).

     Deliberately does NOT go through media-load's IPC path (that one
     returns a data: URL meant to be EMBEDDED into the card forever) —
     a file-reference card's whole point is pointing at a file without
     embedding it, so this re-reads the PDF's bytes from disk fresh on
     every render via its own pdf-read-bytes IPC call and never persists
     what it read. Same disclosed limitation as every other file-ref
     card: if the file moves, the preview breaks until re-pointed. */
  function isPdfPath(p) {
    return /\.pdf$/i.test((p || '').trim());
  }

  /* Direct feedback: "any image reference card should show the image
     itself", a file-ref card pointing at an image showed only the
     generic file icon, same as a .zip or .docx would. Same extension
     list main.js's 'media-load' IPC handler already allows for a real
     (embedded) image card, reusing it here keeps "which files count as
     an image" defined in exactly one place in spirit, even though this
     path calls loadMedia() fresh per render rather than embedding. */
  function isImagePath(p) {
    return /\.(jpe?g|png|gif|bmp|webp)$/i.test((p || '').trim());
  }

  /* Adobe files that get a real in-card preview: Photoshop (PSD/PSB), Illustrator
     (AI), XD, InDesign, and Fresco (which explains how to export, since Fresco
     cannot save its own files locally). main.js's adobe-preview decides what
     can actually be drawn. */
  function isAdobePath(p) {
    return /\.(psd|psb|ai|xd|indd|indt|fresco)$/i.test((p || '').trim());
  }

  /* 9.2.0 — Radiance HDR (.hdr/.pic) and OpenEXR (.exr): matches
     hdr-preview.js's own EXTENSIONS list. */
  function isHdrPath(p) {
    return /\.(hdr|pic|exr)$/i.test((p || '').trim());
  }

  /* 9.3.0 — Krita: matches paint-preview.js's own EXTENSIONS list. */
  /* Documents, archives and other harmless files Kanvaz cannot preview still belong on a board: they become a file reference card
     (name, location, and Open with the default app). Programs and scripts are not on this list on purpose. */
  var REFERENCE_EXTS = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'epub', 'zip', '7z', 'rar', 'svg', 'avif', 'ico', 'tif', 'tiff', 'heic', 'ttf', 'otf', 'woff', 'woff2', 'ai', 'eps', 'sketch', 'fig'];
  function isReferencePath(p) {
    var e = String(p || '').split('.').pop().toLowerCase();
    return REFERENCE_EXTS.indexOf(e) !== -1;
  }

  function isKraPath(p) {
    return /\.kra$/i.test((p || '').trim());
  }

  /* Text-like files that get a rendered in-card preview (main.js's
     text-read-preview holds the authoritative allowlist and refuses the
     rest — this only decides whether to TRY). */
  function isTextPreviewPath(p) {
    return /\.(txt|md|markdown|log|json|csv|tsv|xml|ya?ml|ini|toml|js|ts|py|html|css|c|cpp|h|rs|go|java|sh|bat|glsl|frag|vert|usda)$/i.test((p || '').trim());
  }

  /* Electron's bundled Chromium lags a couple of years behind the
     absolute newest JS engine features by design (this project doesn't
     chase every Electron point release), pdfjs-dist's own "legacy"
     build already backs off some of the newest syntax, but still
     assumes `Promise.withResolvers` (Chrome 119+) exists. Rather than
     chase an ever-older pdfjs-dist version hoping to find one with zero
     assumptions beyond this runtime's actual baseline, polyfill the one
     specific gap directly — a five-line, spec-accurate implementation,
     not a shim pretending to be something bigger. */
  if (typeof Promise.withResolvers !== 'function') {
    Promise.withResolvers = function() {
      var resolve, reject;
      var promise = new Promise(function(res, rej) { resolve = res; reject = rej; });
      return { promise: promise, resolve: resolve, reject: reject };
    };
  }

  var pdfjsLoadPromise = null;
  function loadPdfJs() {
    if (!pdfjsLoadPromise) {
      pdfjsLoadPromise = import('./vendor/pdfjs/pdf.min.mjs').then(function(lib) {
        /* Points at a thin wrapper, not pdf.worker.min.mjs directly —
           the Promise.withResolvers polyfill above only patches THIS
           (main) thread's global scope; a Worker gets its own separate
           globals and needs the exact same patch applied inside it. */
        lib.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/pdf.worker.wrapper.mjs';
        return lib;
      });
    }
    return pdfjsLoadPromise;
  }

  /* Warm pdf.js while the app is idle so the first PDF does not wait for the library to load. */
  if (typeof requestIdleCallback === 'function') requestIdleCallback(function() { loadPdfJs().catch(function() {}); }, { timeout: 4000 });

  function base64ToUint8Array(base64) {
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  /* Card id -> pdf.js document instance, so removeCardCore()/clearAll()/
     the "Change file" re-point-away-from-PDF path can .destroy() it.
     Audit fix: this didn't exist before: a PDF preview's pdf.js document
     (which owns its own decoded-page cache and, for the Worker build,
     a live Worker thread) was never released on delete, a real memory
     leak matching the same class of bug already fixed for video/audio
     decoders in removeCardCore/clearAll. */
  var pdfPreviewDocs = {};

  /* Card id -> a counter bumped every time a load starts or is disposed for
     that id, so an in-flight load that's been superseded (delete-while-
     loading then undo recreating the same id; rapid "Change file") can tell
     it's stale and destroy itself instead of overwriting the current entry.
     buildAdobePreview's PDF-compatible .ai path only reaches buildPdfPreview
     after its own async IPC round-trip, so it races this way more easily
     than a direct .pdf card does — same guard covers both since they share
     this one function. */
  var pdfPreviewGen = {};

  /* Card id -> that card's own renderPage(), so changing the global preview-
     quality setting (or a per-card override) can re-render already-open PDF
     previews at the new DPI immediately, instead of only taking effect the
     next time the card happens to rebuild (reload, undo/redo, reopening the
     board). See applyPreviewQuality() near the 3D card code, which drives
     both this and the 3D renderers' pixel ratio from one place. */
  var pdfPreviewRerender = {};

  /* This pdf.js build has no PDFDocumentProxy.destroy(); the loading task owns the worker and the decoded
     pages. Releases whichever one exists. */
  function releasePdfDoc(doc) {
    if (!doc) return;
    try {
      if (typeof doc.destroy === 'function') doc.destroy();
      else if (doc.loadingTask && typeof doc.loadingTask.destroy === 'function') doc.loadingTask.destroy();
    } catch (e) { console.warn('[Kanvaz] pdf.js document dispose failed:', e); }
  }

  function disposePdfPreview(id) {
    pdfPreviewGen[id] = (pdfPreviewGen[id] || 0) + 1;
    delete pdfPreviewRerender[id];
    var doc = pdfPreviewDocs[id];
    if (!doc) return;
    delete pdfPreviewDocs[id];
    releasePdfDoc(doc);
  }

  function buildPdfPreview(el, card) {
    var wrap = document.createElement('div');
    wrap.className = 'pdf-preview';

    var scrollArea = document.createElement('div');
    scrollArea.className = 'pdf-scroll-area';
    /* Scrolling/zooming INSIDE the preview must not also pan/zoom the
       whole board underneath it — the world canvas listens for wheel
       globally, same reason note-card textareas already have to guard
       their own scroll interactions. */
    scrollArea.addEventListener('wheel', function(e) { e.stopPropagation(); });
    scrollArea.addEventListener('mousedown', function(e) { e.stopPropagation(); });

    var canvas = document.createElement('canvas');
    scrollArea.appendChild(canvas);
    wrap.appendChild(scrollArea);

    var statusEl = document.createElement('div');
    statusEl.className = 'pdf-status';
    statusEl.textContent = 'Loading PDF…';
    scrollArea.appendChild(statusEl);

    var toolbar = document.createElement('div');
    toolbar.className = 'pdf-toolbar';

    function toolBtn(svg, title) {
      var b = document.createElement('button');
      b.className = 'pdf-toolbar-btn';
      b.innerHTML = svg;
      b.title = title;
      b.addEventListener('mousedown', function(e) { e.stopPropagation(); });
      return b;
    }

    var prevBtn = toolBtn(FRAME_BACK_ICON, 'Previous page');
    var pageLabel = document.createElement('span');
    pageLabel.className = 'pdf-page-label';
    pageLabel.textContent = '–';
    var nextBtn = toolBtn(FRAME_FORWARD_ICON, 'Next page');
    var zoomOutBtn = toolBtn('<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="7" cy="7" r="5"/><line x1="4.5" y1="7" x2="9.5" y2="7" stroke-linecap="round"/><line x1="11" y1="11" x2="14" y2="14" stroke-linecap="round"/></svg>', 'Zoom out');
    var zoomInBtn = toolBtn('<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="7" cy="7" r="5"/><line x1="4.5" y1="7" x2="9.5" y2="7" stroke-linecap="round"/><line x1="7" y1="4.5" x2="7" y2="9.5" stroke-linecap="round"/><line x1="11" y1="11" x2="14" y2="14" stroke-linecap="round"/></svg>', 'Zoom in');

    toolbar.appendChild(prevBtn);
    toolbar.appendChild(pageLabel);
    toolbar.appendChild(nextBtn);
    toolbar.appendChild(zoomOutBtn);
    toolbar.appendChild(zoomInBtn);
    wrap.appendChild(toolbar);

    el.appendChild(wrap);

    var state = {
      doc: null,
      page: (card.pdfPage && card.pdfPage >= 1) ? card.pdfPage : 1,
      zoom: card.pdfZoom || 1,
      numPages: 0
    };
    pdfPreviewRerender[card.id] = function() { renderPage(); };

    function renderPage() {
      if (!state.doc) return;
      state.doc.getPage(state.page).then(function(page) {
        /* First view of a PDF with no saved zoom: fit the page to the card's
           width instead of opening at 1 CSS px per PDF point (which showed
           only the top-left corner of anything larger than the card). Not
           written to card.pdfZoom, so it re-fits if the card is resized and
           reopened; a zoom the user picks IS saved as before. */
        if (!card.pdfZoom && !state.fitDone) {
          state.fitDone = true;
          var base = page.getViewport({ scale: 1 });
          var avail = (scrollArea.clientWidth || 300) - 24;
          if (base.width > 0 && avail > 40) state.zoom = Math.max(0.25, Math.min(4, avail / base.width));
        }
        /* Draw at the screen's real pixel density so text and line art are
           crisp on high-DPI displays; the canvas is then sized back down in
           CSS pixels. Capped by the preview-quality setting (Low/Medium/
           High, global default or this card's own override) rather than
           always going straight to the sharpest — see preview-quality.js. */
        var dpr = KanvazPreviewQuality.pdfDprFor(currentPreviewQuality(card), window.devicePixelRatio || 1);
        var viewport = page.getViewport({ scale: state.zoom * dpr });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = Math.floor(viewport.width / dpr) + 'px';
        canvas.style.height = Math.floor(viewport.height / dpr) + 'px';
        var ctx = canvas.getContext('2d');
        page.render({ canvasContext: ctx, viewport: viewport });
        pageLabel.textContent = state.page + ' / ' + state.numPages;
        prevBtn.disabled = state.page <= 1;
        nextBtn.disabled = state.page >= state.numPages;
      }).catch(function(e) {
        statusEl.textContent = 'Could not render page: ' + e.message;
        statusEl.style.display = '';
      });
    }

    prevBtn.onclick = function() {
      if (state.page <= 1) return;
      state.page--;
      card.pdfPage = state.page;
      KanvazApp.markDirty();
      renderPage();
    };
    nextBtn.onclick = function() {
      if (state.page >= state.numPages) return;
      state.page++;
      card.pdfPage = state.page;
      KanvazApp.markDirty();
      renderPage();
    };
    zoomInBtn.onclick = function() {
      state.zoom = Math.min(4, state.zoom + 0.25);
      card.pdfZoom = state.zoom;
      KanvazApp.markDirty();
      renderPage();
    };
    zoomOutBtn.onclick = function() {
      state.zoom = Math.max(0.25, state.zoom - 0.25);
      card.pdfZoom = state.zoom;
      KanvazApp.markDirty();
      renderPage();
    };

    if (!card.path) {
      statusEl.textContent = 'No file path set for this card.';
      return;
    }

    /* Claims this load as the current one for card.id — see pdfPreviewGen's
       comment above. Bumped (not just read) here, not only in
       disposePdfPreview(), so two buildPdfPreview() calls racing for the
       same still-attached el (e.g. "Change file" fired twice before the
       first load finishes) also resolve in favor of whichever started
       last, instead of whichever's IPC round-trip happens to finish last. */
    var myGen = (pdfPreviewGen[card.id] = (pdfPreviewGen[card.id] || 0) + 1);

    KanvazBridge.readPdfBytes(card.path).then(function(res) {
      if (!res || !res.ok) {
        statusEl.textContent = 'Could not read PDF: ' + ((res && res.error) || 'unknown error');
        return Promise.reject(new Error('read failed'));
      }
      var bytes = res.bytes ? new Uint8Array(res.bytes.buffer ? res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.byteLength) : res.bytes) : base64ToUint8Array(res.base64);
      return loadPdfJs().then(function(lib) {
        return lib.getDocument({ data: bytes }).promise;
      });
    }).then(function(doc) {
      /* Stale if the card element was torn down (deleted, or a full
         clearAll()/deserialise() rebuild from undo/redo) or if a newer
         load for this same id has since started — either way this doc
         must never enter pdfPreviewDocs, only be released right away. A
         non-conforming resolved value (defensive: should always be a
         real pdf.js PDFDocumentProxy, but never trust an async result
         blindly) gets the same treatment instead of being stored. */
      var stale = !document.body.contains(el) || pdfPreviewGen[card.id] !== myGen;
      var isRealDoc = !!doc && typeof doc.getPage === 'function';
      if (stale || !isRealDoc) {
        if (isRealDoc) releasePdfDoc(doc);
        else if (doc) console.warn('[Kanvaz] pdf.js load for card ' + card.id + ' resolved with an unexpected object; not stored.');
        return;
      }
      state.doc = doc;
      pdfPreviewDocs[card.id] = doc;
      state.numPages = doc.numPages;
      if (state.page > state.numPages) state.page = 1;
      statusEl.style.display = 'none';
      renderPage();
    }).catch(function(e) {
      if (statusEl.style.display !== 'none') {
        statusEl.textContent = statusEl.textContent.indexOf('Could not') === 0 ? statusEl.textContent : ('Could not load PDF: ' + e.message);
      }
    });
  }

  /* Real inline preview for a file-ref card pointing at an image —
     mirrors buildPdfPreview's own disclosed limitation exactly: reads
     the file fresh via KanvazBridge.loadMedia() on every render and
     never persists the result onto card.dataUrl. A file reference
     stays a reference, not an embed — if the file moves, the preview
     breaks until re-pointed via Change, same as PDF. No disposal
     function needed here (unlike PDF's pdf.js document handle) since
     an <img> with a data: URL is just a DOM node + a string, garbage
     collected normally once the card element is removed. */
  function buildFileImagePreview(el, card) {
    var wrap = document.createElement('div');
    wrap.className = 'file-image-preview';

    var statusEl = document.createElement('div');
    statusEl.className = 'pdf-status';
    statusEl.textContent = 'Loading…';
    wrap.appendChild(statusEl);

    var img = document.createElement('img');
    img.style.display = 'none';
    wrap.appendChild(img);

    el.appendChild(wrap);

    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.loadMedia) return;
    KanvazBridge.loadMedia(card.path).then(function(res) {
      if (!document.body.contains(el)) return; /* card deleted while loading */
      if (!res || !res.ok || !res.dataUrl) {
        statusEl.textContent = 'Could not load image' + (res && res.error ? ': ' + res.error : '');
        return;
      }
      img.src = res.dataUrl;
      img.onload = function() { statusEl.style.display = 'none'; img.style.display = ''; };
      img.onerror = function() { statusEl.textContent = 'Could not load image'; };
    }).catch(function(e) {
      if (!document.body.contains(el)) return;
      statusEl.textContent = 'Could not load image: ' + e.message;
    });
  }

  /* In-card preview for an Adobe file. The picture comes from main.js
     (adobe-preview: PSD/PSB composite decoded and downscaled to at most 3072px
     so it stays sharp when the card is enlarged; XD renditions; embedded
     thumbnails). A PDF-compatible .ai is handed to the PDF viewer instead. When
     no preview is possible the reason is shown in the card, not a blank. */
  function buildAdobePreview(el, card) {
    var wrap = document.createElement('div');
    wrap.className = 'file-image-preview';

    var statusEl = document.createElement('div');
    statusEl.className = 'pdf-status';
    statusEl.textContent = 'Loading preview…';
    wrap.appendChild(statusEl);

    var img = document.createElement('img');
    img.style.display = 'none';
    img.draggable = false;
    wrap.appendChild(img);

    var noteEl = document.createElement('div');
    noteEl.className = 'file-preview-note';
    noteEl.style.display = 'none';
    wrap.appendChild(noteEl);

    el.appendChild(wrap);

    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.adobePreview) return;
    KanvazBridge.adobePreview(card.path, currentPreviewQuality(card)).then(function(res) {
      if (!document.body.contains(el)) return; /* card deleted while loading */
      if (res && res.ok && res.kind === 'pdf') {
        wrap.remove();
        buildPdfPreview(el, card);
        /* buildPdfPreview() appends, but this card's label row was already
           added while the request was in flight; put the viewer back ahead of
           it, where a .pdf card has it, or the label jumps to the top. */
        var pv = el.querySelector('.pdf-preview'), lbl = el.querySelector('.url-body');
        if (pv && lbl) el.insertBefore(pv, lbl);
        return;
      }
      if (!res || !res.ok || !res.dataUrl) {
        statusEl.textContent = (res && res.reason) || 'No preview available for this file.';
        statusEl.classList.add('file-preview-reason');
        return;
      }
      img.src = res.dataUrl;
      img.onload = function() {
        statusEl.style.display = 'none';
        img.style.display = '';
        var bits = [];
        if (res.srcWidth && res.srcHeight) bits.push(res.srcWidth + ' × ' + res.srcHeight + ' px');
        if (res.note) bits.push(res.note);
        if (bits.length) { noteEl.textContent = bits.join(' · '); noteEl.title = noteEl.textContent; noteEl.style.display = ''; }
      };
      img.onerror = function() { statusEl.textContent = 'Could not show the preview image'; };
    }).catch(function(e) {
      if (!document.body.contains(el)) return;
      statusEl.textContent = 'Could not preview this file: ' + e.message;
    });
  }

  /* In-card preview for a Radiance HDR / OpenEXR file. main.js decodes and
     tone-maps it down to a normal PNG (hdr-preview.js — auto-exposure +
     Reinhard, not colour-managed, see that module's own comment); shown
     the same way an Adobe preview is, including the same quality control
     and "no preview possible" fallback text for a compression scheme this
     round doesn't decode (PIZ/ZIP/etc. on an .exr). */
  function buildHdrPreview(el, card) {
    var wrap = document.createElement('div');
    wrap.className = 'file-image-preview';

    var statusEl = document.createElement('div');
    statusEl.className = 'pdf-status';
    statusEl.textContent = 'Loading preview…';
    wrap.appendChild(statusEl);

    var img = document.createElement('img');
    img.style.display = 'none';
    img.draggable = false;
    wrap.appendChild(img);

    var noteEl = document.createElement('div');
    noteEl.className = 'file-preview-note';
    noteEl.style.display = 'none';
    wrap.appendChild(noteEl);

    el.appendChild(wrap);

    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.hdrPreview) return;
    KanvazBridge.hdrPreview(card.path, currentPreviewQuality(card)).then(function(res) {
      if (!document.body.contains(el)) return; /* card deleted while loading */
      if (!res || !res.ok || !res.dataUrl) {
        statusEl.textContent = (res && res.reason) || 'No preview available for this file.';
        statusEl.classList.add('file-preview-reason');
        return;
      }
      img.src = res.dataUrl;
      img.onload = function() {
        statusEl.style.display = 'none';
        img.style.display = '';
        var bits = [];
        if (res.width && res.height) bits.push(res.width + ' × ' + res.height + ' px');
        if (res.note) bits.push(res.note);
        if (bits.length) { noteEl.textContent = bits.join(' · '); noteEl.title = noteEl.textContent; noteEl.style.display = ''; }
      };
      img.onerror = function() { statusEl.textContent = 'Could not show the preview image'; };
    }).catch(function(e) {
      if (!document.body.contains(el)) return;
      statusEl.textContent = 'Could not preview this file: ' + e.message;
    });
  }

  /* In-card preview for a Krita (.kra) file — the real whole-canvas
     "preview.png"/"mergedimage.png" Krita itself saves inside the .kra
     zip (paint-preview.js), shown as-is (no quality tiering: unlike HDR/
     Adobe previews, nothing is decoded/re-rendered here, so there's no
     "sharper vs. lighter" tradeoff to expose a control for). */
  function buildKraPreview(el, card) {
    var wrap = document.createElement('div');
    wrap.className = 'file-image-preview';

    var statusEl = document.createElement('div');
    statusEl.className = 'pdf-status';
    statusEl.textContent = 'Loading preview…';
    wrap.appendChild(statusEl);

    var img = document.createElement('img');
    img.style.display = 'none';
    img.draggable = false;
    wrap.appendChild(img);

    el.appendChild(wrap);

    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.paintPreview) return;
    KanvazBridge.paintPreview(card.path).then(function(res) {
      if (!document.body.contains(el)) return; /* card deleted while loading */
      if (!res || !res.ok || !res.dataUrl) {
        statusEl.textContent = (res && res.reason) || 'No preview available for this file.';
        statusEl.classList.add('file-preview-reason');
        return;
      }
      img.src = res.dataUrl;
      img.onload = function() { statusEl.style.display = 'none'; img.style.display = ''; };
      img.onerror = function() { statusEl.textContent = 'Could not show the preview image'; };
    }).catch(function(e) {
      if (!document.body.contains(el)) return;
      statusEl.textContent = 'Could not preview this file: ' + e.message;
    });
  }

  /* Rendered text preview for a file-ref card ("text files must come in a
     side window in the canvas with text rendered"). Same contract as the
     PDF/image previews: read fresh per render, never persisted onto the
     card. Text goes in via textContent (never innerHTML) so a hostile
     .html/.md file is displayed as text, not executed. Only the first
     256KB is read; a truncation note says so. */
  function buildTextFilePreview(el, card) {
    var wrap = document.createElement('div');
    wrap.className = 'file-text-preview';
    var pre = document.createElement('pre');
    pre.className = 'file-text-pre';
    pre.textContent = 'Loading…';
    wrap.appendChild(pre);
    var note = document.createElement('div');
    note.className = 'file-text-note';
    note.style.display = 'none';
    wrap.appendChild(note);
    wrap.addEventListener('wheel', function(e) { e.stopPropagation(); });
    wrap.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    el.appendChild(wrap);
    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.readTextPreview) return;
    KanvazBridge.readTextPreview(card.path).then(function(res) {
      if (!document.body.contains(el)) return;
      if (!res || !res.ok) {
        pre.textContent = 'Could not preview' + (res && res.error ? ': ' + res.error : '');
        return;
      }
      pre.textContent = res.text.length ? res.text : '(empty file)';
      if (res.truncated) {
        note.textContent = 'Showing the first 256 KB of ' + Math.round(res.totalBytes / 1024) + ' KB, open the file to see the rest.';
        note.style.display = '';
      }
    }).catch(function(e) {
      if (!document.body.contains(el)) return;
      pre.textContent = 'Could not preview: ' + e.message;
    });
  }

  function buildFileRefCard(el, card) {
    var accent = document.createElement('div');
    accent.className = 'url-accent-bar file-type-icon';
    accent.innerHTML = FILE_ICON_BASE;

    function updateIcon() {
      var label = fileIconLabel(card.path);
      var existingTag = accent.querySelector('.file-type-tag');
      if (existingTag) existingTag.remove();
      if (label) {
        var tag = document.createElement('span');
        tag.className = 'file-type-tag';
        tag.textContent = label;
        accent.appendChild(tag);
      }
    }

    updateIcon();
    el.appendChild(accent);

    /* v7.x — a .pdf gets a real in-card scroll/zoom preview between the
       accent bar and the label/button row below, which stays unchanged
       for every file type including PDF (Open/Change both still make
       sense for a PDF reference exactly like any other file). The
       modifier class switches .card-file's default "center a compact
       icon+label" layout to "fill the resizable card with the preview,
       label row pinned at the bottom", scoped to this one card so
       every other file-ref card's compact look is untouched. */
    if (isPdfPath(card.path)) {
      el.classList.add('has-file-preview');
      buildPdfPreview(el, card);
    } else if (isImagePath(card.path)) {
      el.classList.add('has-file-preview');
      buildFileImagePreview(el, card);
    } else if (isTextPreviewPath(card.path)) {
      el.classList.add('has-file-preview');
      buildTextFilePreview(el, card);
    } else if (isAdobePath(card.path)) {
      el.classList.add('has-file-preview');
      buildAdobePreview(el, card);
    } else if (isHdrPath(card.path)) {
      el.classList.add('has-file-preview');
      buildHdrPreview(el, card);
    } else if (isKraPath(card.path)) {
      el.classList.add('has-file-preview');
      buildKraPreview(el, card);
    }

    var body = document.createElement('div');
    body.className = 'url-body';

    var label = document.createElement('span');
    label.className = 'url-label ellipsis';
    label.title = card.path || '';
    label.textContent = card.name || 'File reference';

    var openBtn = document.createElement('button');
    openBtn.className = 'url-open-btn';
    openBtn.innerHTML = OPEN_ICON;
    openBtn.title = 'Open with your default app for this file type';
    openBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
      if (!card.path) return;
      KanvazBridge.openPath(card.path).then(function(err) {
        if (err) KanvazUI.toast(err, 'error');
      });
    });
    openBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });

    var changeBtn = document.createElement('button');
    changeBtn.className = 'url-open-btn';
    changeBtn.innerHTML = CHANGE_ICON;
    changeBtn.title = 'Point this card at a different file';
    changeBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (el.dataset.justDragged) { delete el.dataset.justDragged; return; }
      /* buildFileRefCard() is only ever reached via renderCard()'s
         card.type === 'file' branch, a 'pdf' card.type was a ghost
         registry entry with no creation path, now removed (see
         reference-types.js), so this was permanently dead code. No
         extension filter for a generic file reference. */
      var ext = null;
      KanvazBridge.openRefFileDialog(ext).then(function(p) {
        if (!p) return;
        card.path = p;
        card.name = basenameOf(p);
        label.textContent = card.name;
        label.title = card.path;
        updateIcon();
        var barName = el.querySelector('.card-bar-title');
        if (barName) barName.textContent = card.name;

        rebuildFileCardPreview(el, card);
        KanvazApp.markDirty();
        KanvazHistory.push();
        emitCardEvent('cardUpdate', card);
      }).catch(function(e) { console.warn('[Kanvaz] openRefFileDialog IPC failed:', e); });
    });
    changeBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });

    body.appendChild(label);
    body.appendChild(changeBtn);
    body.appendChild(openBtn);
    el.appendChild(body);
  }

  /* Rebuilds a file-ref card's in-card preview in place, without touching
     card.path, same "dispose old, detect type, build fresh" logic
     changeBtn above uses when re-pointing to a different file, pulled out
     so anything that needs today's file re-rendered at today's settings
     (Properties' per-card preview-quality override, currently) can call it
     without faking a file re-point.
     Audit fix (originally found re-pointing PDF -> a different PDF): reusing
     the SAME preview type used to hit neither add/remove branch below,
     leaving the old, now-wrong preview sitting there unchanged — every call
     now rebuilds fresh regardless of whether the detected type changed. */
  function rebuildFileCardPreview(el, card) {
    var existingPreview = el.querySelector('.pdf-preview, .file-image-preview, .file-text-preview');
    disposePdfPreview(card.id);
    if (isPdfPath(card.path)) {
      delete card.pdfPage; delete card.pdfZoom;
      if (existingPreview) existingPreview.remove();
      el.classList.add('has-file-preview');
      buildPdfPreview(el, card);
    } else if (isImagePath(card.path)) {
      if (existingPreview) existingPreview.remove();
      el.classList.add('has-file-preview');
      buildFileImagePreview(el, card);
    } else if (isTextPreviewPath(card.path)) {
      if (existingPreview) existingPreview.remove();
      el.classList.add('has-file-preview');
      buildTextFilePreview(el, card);
    } else if (isAdobePath(card.path)) {
      if (existingPreview) existingPreview.remove();
      el.classList.add('has-file-preview');
      buildAdobePreview(el, card);
    } else if (isHdrPath(card.path)) {
      if (existingPreview) existingPreview.remove();
      el.classList.add('has-file-preview');
      buildHdrPreview(el, card);
    } else if (isKraPath(card.path)) {
      if (existingPreview) existingPreview.remove();
      el.classList.add('has-file-preview');
      buildKraPreview(el, card);
    } else if (existingPreview) {
      el.classList.remove('has-file-preview');
      existingPreview.remove();
    }
  }

  /* ══════════════════════════════════════════════════════════════
     3D model card (v7.x), Kanvaz's 5th flagship feature.
     Renders card.dataUrl (an embedded GLB/glTF/OBJ/FBX, per the
     "embed like image/video/audio, not file-reference like .pdf"
     architecture decision) via a vendored Three.js. This UI is
     deliberately plain/functional — the user is designing the real
     UI in Figma separately and will re-skin this later — but the
     underlying wiring (render modes, animation, disposal) is meant
     to be correct and complete now.
     ══════════════════════════════════════════════════════════════ */

  /* Low/Medium/High preview quality: this card's own override (Properties
     → "Preview quality") if it set one, else the global Settings value, else
     the hard default — see preview-quality.js. KanvazUI may not exist yet
     during very early boot (defensive only; by the time any card actually
     renders, it always does). */
  function currentPreviewQuality(card) {
    var global = (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings().previewQuality : undefined;
    return KanvazPreviewQuality.resolve(card && card.previewQuality, global);
  }

  /* Card id -> { dispose: fn } for every live 3D viewer, so
     removeCardCore()/clearAll() can release GPU resources (geometries,
     materials, textures, the renderer's WebGL context, the ResizeObserver,
     any in-flight rAF loop) instead of leaking them the way a plain DOM
     removal would. */
  var model3dInstances = {};

  function disposeModel3D(id) {
    var inst = model3dInstances[id];
    if (!inst) return;
    delete model3dInstances[id];
    try { inst.dispose(); } catch (e) { console.warn('[Kanvaz] 3D viewer dispose failed:', e); }
  }

  /* Called from ui.js's applySettings() whenever the global preview-quality
     setting changes, so every already-open 3D and PDF card re-renders at
     the new cap immediately, changing the setting shouldn't require
     reopening the board to see it take effect. Adobe-file previews are not
     re-applied live here (each is a one-shot main-process decode+resize,
     not a redrawable canvas like these two) — a changed quality applies
     the next time that card's preview is (re)built. */
  function applyPreviewQuality() {
    var id;
    for (id in model3dInstances) {
      if (model3dInstances.hasOwnProperty(id) && model3dInstances[id].applyPreviewQuality) {
        try { model3dInstances[id].applyPreviewQuality(); } catch (e) { /* card mid-teardown */ }
      }
    }
    for (id in pdfPreviewRerender) {
      if (pdfPreviewRerender.hasOwnProperty(id)) {
        try { pdfPreviewRerender[id](); } catch (e) { /* card mid-teardown */ }
      }
    }
  }

  /* setRenderMode/setBgColor/resetCamera only exist once Three.js and
     the model have actually finished loading (loadThreeJs().then(...)
     in buildModel3DCard) — null while a card is still mid-load, which
     callers (Properties panel) need to handle same as any other
     "card exists but its live element/state isn't ready yet" case. */
  function getModel3DControls(id) {
    var inst = model3dInstances[id];
    if (!inst || !inst.setRenderMode) return null;
    return inst;
  }

  /* Electron 22's bundled Chromium is old enough that dynamic import()
     of these ES module files still works fine (unlike pdf.js, Three.js
     0.186 doesn't reach for anything newer than this runtime supports),
     so no polyfill is needed here the way pdf.js needed Promise.withResolvers. */
  var threeLoadPromise = null;
  function loadThreeJs() {
    if (!threeLoadPromise) {
      threeLoadPromise = Promise.all([
        import('./vendor/three/three.module.js'),
        import('./vendor/three/loaders/GLTFLoader.js'),
        import('./vendor/three/loaders/OBJLoader.js'),
        import('./vendor/three/loaders/MTLLoader.js'),
        import('./vendor/three/loaders/FBXLoader.js'),
        import('./vendor/three/loaders/STLLoader.js'),
        import('./vendor/three/loaders/PLYLoader.js'),
        import('./vendor/three/loaders/VOXLoader.js'),
        import('./vendor/three/loaders/USDLoader.js'),
        import('./vendor/three/controls/OrbitControls.js')
      ]).then(function(mods) {
        return {
          THREE:          mods[0],
          GLTFLoader:     mods[1].GLTFLoader,
          OBJLoader:      mods[2].OBJLoader,
          MTLLoader:      mods[3].MTLLoader,
          FBXLoader:      mods[4].FBXLoader,
          STLLoader:      mods[5].STLLoader,
          PLYLoader:      mods[6].PLYLoader,
          VOXLoader:      mods[7].VOXLoader,
          buildVoxMesh:   mods[7].buildMesh,
          USDLoader:      mods[8].USDLoader,
          OrbitControls:  mods[9].OrbitControls
        };
      });
    }
    return threeLoadPromise;
  }

  function model3dDataToArrayBuffer(dataUrl) {
    var base64 = dataUrl.substring(dataUrl.indexOf(',') + 1);
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  function model3dDataToText(dataUrl) {
    var buf = model3dDataToArrayBuffer(dataUrl);
    return new TextDecoder('utf-8').decode(buf);
  }

  /* Loads card.dataUrl into a THREE.Object3D per card.modelFormat.
     onLoad(root, animations). GLTFLoader/FBXLoader/OBJLoader.parse() all
     work directly off the already-embedded bytes — nothing re-reads from
     disk, matching the embedded-card architecture decision. A .gltf (as
     opposed to .glb) that references external .bin/texture files by
     relative path will fail those specific resource loads since there's
     no filesystem/server to resolve them against — a disclosed
     limitation, same class as FBX being "best-effort": only a
     self-contained (embedded-buffers) .gltf or a .glb is guaranteed to
     fully render. */
  /* A glTF/USD can reference external resources by URI. parse() is given no
     base path, so nothing legitimate is ever fetched this way, but a hostile
     file could name file://host/share/x.png (an SMB connection that leaks
     the user's NTLM hash) or a remote URL. Every URL is rewritten to an
     empty data URL unless it is already an embedded data:/blob: resource. */
  function makeLocalOnlyLoadingManager(three) {
    var mgr = new three.THREE.LoadingManager();
    mgr.setURLModifier(function(u) {
      return /^(data|blob):/i.test(String(u)) ? u : 'data:,';
    });
    return mgr;
  }

  /* Up axis. STL is Z-up by universal convention (CAD, slicers, Blender's
     exporter), so without a correction an STL lies on its back in this
     Y-up viewer (found live 2026-09-20). Every other format defaults to
     Y-up (glTF/OBJ/FBX carry or assume it; USD's own upAxis is handled by
     its loader). PLY has no standard, so it stays Y-up until the user
     flips it: card.upAxis ('y' | 'z') is the per-card override, set from
     the Properties panel. */
  function getModelUpAxis(card) {
    if (card && (card.upAxis === 'y' || card.upAxis === 'z')) return card.upAxis;
    return (card && card.modelFormat === 'stl') ? 'z' : 'y';
  }

  function setModelUpAxis(id, axis) {
    var card = cards[id];
    var el = document.getElementById(id);
    if (!card || card.type !== 'model3d' || (axis !== 'y' && axis !== 'z')) return false;
    card.upAxis = axis;
    /* a saved camera was framed for the old orientation; drop it so the
       rebuilt viewer re-frames the model */
    card.cameraPosition = null;
    card.cameraTarget = null;
    if (el) rebuildCardMedia(el, card);
    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
    return true;
  }

  function loadModelIntoScene(card, three, onLoad, onError) {
    var format = card.modelFormat;
    if (getModelUpAxis(card) === 'z') {
      var loadedOnLoad = onLoad;
      onLoad = function(root, animations) {
        var upFix = new three.THREE.Group();
        upFix.add(root);
        upFix.rotation.x = -Math.PI / 2;
        loadedOnLoad(upFix, animations);
      };
    }
    try {
      if (format === 'glb' || format === 'gltf') {
        var gltfLoader = new three.GLTFLoader(makeLocalOnlyLoadingManager(three));
        gltfLoader.parse(model3dDataToArrayBuffer(card.dataUrl), '', function(gltf) {
          onLoad(gltf.scene, gltf.animations || []);
        }, onError);
      } else if (format === 'obj') {
        var objLoader = new three.OBJLoader();
        /* 9.2.0 — a companion .mtl (found and embedded as text at import
           time by main.js's model-load handler; see findCompanionMtl's own
           comment there for why texture maps it references are never
           resolved). MTLLoader.setMaterials() on the OBJLoader before
           parsing is the documented three.js pairing — same
           local-only LoadingManager as every other loader here, so any
           map_Kd/map_Ks etc. texture reference is rewritten to an empty
           data URL instead of attempting to fetch it from anywhere. A
           malformed .mtl fails parse() and is caught below; the OBJ still
           loads with its default material rather than failing the whole
           card. */
        if (card.mtlText) {
          try {
            var mtlLoader = new three.MTLLoader(makeLocalOnlyLoadingManager(three));
            var materials = mtlLoader.parse(card.mtlText, '');
            materials.preload();
            objLoader.setMaterials(materials);
          } catch (e) {
            console.warn('[Kanvaz] .mtl parse failed, using default material:', e.message);
          }
        }
        var obj = objLoader.parse(model3dDataToText(card.dataUrl));
        onLoad(obj, []);
      } else if (format === 'fbx') {
        var fbxLoader = new three.FBXLoader();
        var fbx = fbxLoader.parse(model3dDataToArrayBuffer(card.dataUrl), '');
        onLoad(fbx, fbx.animations || []);
      } else if (format === 'stl' || format === 'ply') {
        /* STLLoader/PLYLoader.parse() return a bare BufferGeometry, not
           an Object3D tree like the other three loaders — wrap it in a
           Mesh so applyRenderMode()'s root.traverse() + node.isMesh
           check (built for GLTF/OBJ/FBX's own Object3D output) works on
           it unchanged, no special-casing needed anywhere else in the
           3D pipeline. Neither format carries a material, so every STL/
           PLY card gets the same flat default — camera/lighting-side
           make it read as it should, no per-format material story to
           design. computeVertexNormals() only runs when normals are
           actually missing (STL files always ship them; PLY does not
           always), matches Three.js's own loader examples' guidance
           for these two formats specifically. */
        var stlOrPlyLoader = (format === 'stl') ? new three.STLLoader() : new three.PLYLoader();
        var geometry = stlOrPlyLoader.parse(model3dDataToArrayBuffer(card.dataUrl));
        if (!geometry.attributes.normal) geometry.computeVertexNormals();
        var mesh = new three.THREE.Mesh(geometry, new three.THREE.MeshStandardMaterial({ color: 0xb0b0b0, metalness: 0.1, roughness: 0.7 }));
        onLoad(mesh, []);
      } else if (format === 'vox') {
        /* VOXLoader.parse() returns an array of chunks — one per model
           in a multi-model .vox file — each turned into a real, fully
           colored/textured Mesh by the vendored buildMesh() helper
           (greedy-meshed voxel geometry + a MeshStandardMaterial reading
           a baked palette texture, not a placeholder). Only the FIRST
           model renders if the file has more than one, same "first
           only" scope decision already made for multi-clip GLTF
           animations elsewhere in this function, not a new precedent. */
        var voxLoader = new three.VOXLoader();
        var chunks = voxLoader.parse(model3dDataToArrayBuffer(card.dataUrl));
        if (!chunks || !chunks.length) { onError(new Error('Empty or unreadable .vox file')); return; }
        var voxMesh = three.buildVoxMesh(chunks[0]);
        onLoad(voxMesh, []);
      } else if (format === 'usd' || format === 'usda' || format === 'usdc' || format === 'usdz') {
        /* Unlike every other loader here, USDLoader.parse() is itself
           callback-based (onLoad/onError passed straight through, not
           called synchronously) — it awaits per-texture load promises
           internally before firing onLoad, since a USD scene's textures
           may live inside a .usdz zip archive it has to decompress
           first. It also content-sniffs the actual bytes (a zip's PK
           magic, USDC's "PXR-USDC" crate header, else assumes ASCII
           USDA text) rather than trusting the file extension, so the
           same call handles all four extensions without a branch per
           sub-format. No animation extraction path is exposed by this
           loader today, matches OBJLoader's own no-animation contract
           above, not a gap specific to USD. */
        var usdLoader = new three.USDLoader(makeLocalOnlyLoadingManager(three));
        usdLoader.parse(model3dDataToArrayBuffer(card.dataUrl), '', function(group) {
          onLoad(group, []);
        }, onError);
      } else {
        onError(new Error('Unknown 3D model format: ' + format));
      }
    } catch (e) {
      onError(e);
    }
  }

  /* The matcap shading reference and every render mode live in
     model3d-modes.js (a data-driven registry) — see its header. */
  function buildMatcapTexture(THREE) {
    return KanvazModel3DModes.buildMatcapTexture(THREE, document);
  }

  /* A mesh's .material is a single Material object UNLESS it has more
     than one geometry group (multiple material "slots", a very common
     real-world case: most multi-part glTF/FBX exports use this), in
     which case Three.js gives it an ARRAY of materials instead. Every
     piece of code below that touches node.material needs to treat both
     shapes uniformly rather than assuming a single object — an array
     has no .clone()/.dispose()/.map property of its own, so code written
     only for the single-material case silently breaks (throws, caught
     by a try/catch further up, aborting mid-operation) the moment it
     meets a multi-material mesh. */
  function model3dAsMaterialArray(matOrArray) {
    return Array.isArray(matOrArray) ? matOrArray : [matOrArray];
  }

  function model3dDisposeMaterial(mat) {
    if (!mat || typeof mat.dispose !== 'function') return;   /* a hostile file can put anything in a material slot */
    var mapSlots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap',
      'emissiveMap', 'bumpMap', 'displacementMap', 'alphaMap', 'envMap', 'matcap'];
    for (var i = 0; i < mapSlots.length; i++) {
      var tex = mat[mapSlots[i]];
      /* the UV checker texture is shared by every card */
      if (tex && typeof tex.dispose === 'function' && !(tex.userData && tex.userData.kanvazShared)) tex.dispose();
    }
    mat.dispose();
  }

  /* Walks the whole loaded scene disposing every geometry and every
     material this card ever created for it — the as-loaded material,
     PLUS the wireframe clone and Matcap material lazily built per-mesh
     when the user switches render modes (see applyRenderMode below). A
     bare DOM removal would leak all of this: geometries/materials/
     textures live on the GPU, not just in JS heap, so only explicit
     .dispose() calls actually free that memory. */
  function disposeModel3DScene(root) {
    root.traverse(function(node) {
      /* helper meshes (wireframe / overlay) share the parent's geometry and a
         module-wide material: the parent disposes its own geometry, and the
         shared materials must outlive any single card */
      if (KanvazModel3DModes.isHelper(node)) return;
      if (node.geometry) node.geometry.dispose();
      var mats = [];
      function addMats(m) {
        if (!m) return;
        var arr = model3dAsMaterialArray(m);
        for (var i = 0; i < arr.length; i++) {
          if (mats.indexOf(arr[i]) === -1) mats.push(arr[i]);
        }
      }
      addMats(node.material);
      addMats(KanvazModel3DModes.originalMaterial(node));
      var built = KanvazModel3DModes.builtMaterials(node);
      for (var bi = 0; bi < built.length; bi++) addMats(built[bi]);
      for (var i = 0; i < mats.length; i++) model3dDisposeMaterial(mats[i]);
    });
  }

  /* Switches every mesh in the scene to a render mode. Shaded ('normal') is
     the material exactly as the file's own loader produced it; every other
     mode is built lazily, once per mesh, by the registry in
     model3d-modes.js and cached, so toggling is instant. That module also
     documents the multi-material (array) handling. */
  var model3dCheckerTex = null, model3dCheckerThree = null;
  function applyRenderMode(THREE, root, mode, matcapTex) {
    var ctx = { matcapTex: matcapTex };
    /* Only built when UV Grid is actually chosen; one texture shared by every card. */
    if (mode === 'uv') {
      if (!model3dCheckerTex || model3dCheckerThree !== THREE) {
        model3dCheckerTex = KanvazModel3DModes.buildCheckerTexture(THREE, document);
        model3dCheckerThree = THREE;
      }
      ctx.checkerTex = model3dCheckerTex;
    }
    KanvazModel3DModes.applyToScene(THREE, root, mode, ctx);
  }

  /* ── Small popup menu for the 3D strip (view mode, camera view) ──
     items: { header:'Text' } | { label, title, active, disabled, run() }.
     Closes on outside click, Escape, or picking an item. */
  var model3dMenuEl = null;
  var model3dMenuAnchor = null;   /* the button that opened it, lets a card's dispose() tell whether THIS menu is its own */
  function closeModel3DMenu() {
    if (model3dMenuEl && model3dMenuEl.parentNode) model3dMenuEl.parentNode.removeChild(model3dMenuEl);
    model3dMenuEl = null;
    model3dMenuAnchor = null;
    document.removeEventListener('mousedown', model3dMenuOutside, true);
    document.removeEventListener('keydown', model3dMenuKey, true);
  }
  /* Bug-bounty fix (live-verified): this popup is a single module-global
     element shared by every 3D card on the board, not one per card. A
     card's dispose() used to call closeModel3DMenu() unconditionally, so
     deleting/undoing 3D card A while an unrelated 3D card B's mode menu
     happened to be open would snap B's menu shut with no interaction from
     the user. Only close it here if the open menu actually belongs to the
     card that's tearing down. */
  function closeModel3DMenuIfOwnedBy(container) {
    if (model3dMenuAnchor && container.contains(model3dMenuAnchor)) closeModel3DMenu();
  }
  function model3dMenuOutside(e) { if (model3dMenuEl && !model3dMenuEl.contains(e.target)) closeModel3DMenu(); }
  function model3dMenuKey(e) { if (e.key === 'Escape') { e.stopPropagation(); closeModel3DMenu(); } }
  function openModel3DMenu(anchor, items) {
    closeModel3DMenu();
    model3dMenuAnchor = anchor;
    var menu = document.createElement('div');
    menu.className = 'model3d-menu';
    menu.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    menu.addEventListener('wheel', function(e) { e.stopPropagation(); });
    for (var i = 0; i < items.length; i++) {
      (function(it) {
        var row = document.createElement('div');
        if (it.header) {
          row.className = 'model3d-menu-head';
          row.textContent = it.header;
        } else {
          row.className = 'model3d-menu-item' + (it.active ? ' active' : '') + (it.disabled ? ' disabled' : '');
          var dot = document.createElement('span');
          dot.className = 'model3d-menu-dot';
          row.appendChild(dot);
          var lab = document.createElement('span');
          lab.textContent = it.label;
          row.appendChild(lab);
          if (it.title) row.title = it.title;
          if (!it.disabled) {
            row.addEventListener('click', function(e) { e.stopPropagation(); closeModel3DMenu(); it.run(); });
          }
        }
        menu.appendChild(row);
      })(items[i]);
    }
    document.body.appendChild(menu);
    var r = anchor.getBoundingClientRect();
    var mh = menu.offsetHeight, mw = menu.offsetWidth;
    var top = r.bottom + 4;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 4);   /* not enough room below: open above */
    var left = Math.min(Math.max(8, r.left), window.innerWidth - mw - 8);
    menu.style.top = top + 'px';
    menu.style.left = left + 'px';
    model3dMenuEl = menu;
    document.addEventListener('mousedown', model3dMenuOutside, true);
    document.addEventListener('keydown', model3dMenuKey, true);
  }

  /* A Box3 is only trustworthy for camera math when every axis is finite —
     min=+Infinity/max=-Infinity (no real geometry) is the documented empty
     state, but a malformed/hostile accessor (a corrupt min/max on just the
     Y or Z axis, say) can leave exactly one axis non-finite while the
     others look fine. Checking only .x (an earlier version of this check,
     here and at its two other call sites) allowed that through as
     "finite enough," producing an Infinity/NaN camera near/far or position
     that "Reset view", which recomputes the very same box, cannot itself
     recover from. */
  function isFiniteBox(box) {
    return isFinite(box.min.x) && isFinite(box.min.y) && isFinite(box.min.z) &&
           isFinite(box.max.x) && isFinite(box.max.y) && isFinite(box.max.z);
  }

  /* Frames the camera on the loaded object's bounding box — every load
     (and every "Reset view" click) starts from the same predictable
     framed shot. Camera orbit state is deliberately NOT persisted across
     save/reload (disclosed simplicity trade-off from the plan) — this is
     what re-establishes the view every time instead. */
  function frameModel3DCamera(THREE, root, camera, controls) {
    var box = new THREE.Box3().setFromObject(root);
    /* Audit fix: a model with zero actual mesh geometry (a .glb/.obj/.fbx
       that parses fine but contains only lights/cameras/empty nodes, or
       a degenerate export) leaves the box at its default empty state —
       min=+Infinity, max=-Infinity. getSize() then yields -Infinity per
       axis and getCenter() yields NaN (Infinity + -Infinity). The old
       `|| 1` fallback below never caught this because -Infinity is
       truthy, so it silently produced a NaN camera position/target that
       never renders anything and that "Reset view" (which calls this
       same function) can't recover from either. isFinite() catches both
       the NaN and Infinite cases the old falsy-check missed. */
    if (!isFiniteBox(box)) {
      box.min.set(-0.5, -0.5, -0.5);
      box.max.set(0.5, 0.5, 0.5);
    }
    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());
    var maxDim = Math.max(size.x, size.y, size.z) || 1;
    var fovRad = camera.fov * (Math.PI / 180);
    var dist = (maxDim / 2) / Math.tan(fovRad / 2) * 1.6;
    camera.position.set(center.x + dist * 0.55, center.y + dist * 0.4, center.z + dist * 0.72);
    camera.near = Math.max(maxDim / 100, 0.01);
    camera.far  = Math.max(maxDim * 100, 100);
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
  }

  /* Read-only numbers for the Properties panel: geometry size and how many
     distinct materials/textures the model carries. Counts what is loaded,
     so it reflects the file as Kanvaz sees it (a converted .blend included). */
  function model3dStats(THREE, root) {
    var tris = 0, verts = 0, meshes = 0, mats = [], texs = [];
    root.traverse(function(node) {
      if (!node.isMesh || !node.geometry || KanvazModel3DModes.isHelper(node)) return;
      meshes++;
      var g = node.geometry;
      var pos = g.attributes && g.attributes.position;
      if (pos) verts += pos.count;
      tris += g.index ? Math.floor(g.index.count / 3) : (pos ? Math.floor(pos.count / 3) : 0);
      var list = model3dAsMaterialArray(KanvazModel3DModes.originalMaterial(node) || node.material);
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (!m) continue;
        if (mats.indexOf(m) === -1) mats.push(m);
        var slots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'];
        for (var k = 0; k < slots.length; k++) {
          var t = m[slots[k]];
          if (t && texs.indexOf(t) === -1) texs.push(t);
        }
      }
    });
    var box = new THREE.Box3().setFromObject(root);
    var size = box.getSize(new THREE.Vector3());
    var finite = isFinite(size.x) && isFinite(size.y) && isFinite(size.z);
    return {
      triangles: tris, vertices: verts, meshes: meshes,
      materials: mats.length, textures: texs.length,
      size: finite ? { x: size.x, y: size.y, z: size.z } : null
    };
  }

  /* near/far follow the model's size: a saved or preset camera used to keep the
     default 0.01..1000, which clipped a big model away entirely (edge 1000) or
     a tiny one (edge 0.004) once it was restored by undo, rename or reload. */
  function fitClipPlanes(THREE, root, camera) {
    var box = new THREE.Box3().setFromObject(root);
    if (!isFiniteBox(box)) return;
    var maxDim = Math.max.apply(null, [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z]) || 1;
    camera.near = Math.max(maxDim / 1000, 1e-6);
    camera.far = Math.max(maxDim * 200, 100);
    camera.updateProjectionMatrix();
  }

  function buildModel3DCard(el, card) {
    el.classList.add('card-model3d-loading');

    var skeleton = document.createElement('div');
    skeleton.className = 'card-skeleton';
    el.appendChild(skeleton);
    var spinner = document.createElement('div');
    spinner.className = 'card-spinner';
    el.appendChild(spinner);

    var viewport = document.createElement('div');
    viewport.className = 'model3d-viewport';
    /* Bug fix: orbiting/panning/zooming inside the 3D viewport was
       dragging and zooming the WHOLE BOARD underneath it — this listener
       was simply missing. cards.js's world-level mousedown delegate
       (bindDelegatedEvents) falls through to startDrag() for any
       mousedown on a card that isn't one of a short list of known
       interactive regions (video scrub bar, tag chips, etc.); the 3D
       viewport was never added to that list, so every orbit-drag also
       started a real card drag at the same time. Same story for wheel —
       the board's own pan/zoom listens on wheel globally, so scrolling
       to dolly the 3D camera also zoomed the canvas underneath. Matches
       the exact pattern the PDF preview already established for the
       same reason (buildPdfPreview's scrollArea, above). */
    /* Direct feedback: "when in 3d mode if user has zoomed a lot how
       will he move even if he focuses to card since 3d is interactive
      , add something like ctrl and middle mouse [to pan]." Alt+drag
       already pans the whole board from anywhere, even over a card,
       for every OTHER card type (canvas.js), cards.js's own delegated
       mousedown handler bails out on e.altKey before it would ever
       start a card drag, letting the gesture fall through to canvas.js.
       This viewport's OWN mousedown listener (below) never had that
       bailout, so Alt+drag (and plain middle-mouse, which pans
       anywhere else in the app too) got swallowed the instant the
       cursor was over a 3D card. Registered in the CAPTURE phase
       specifically — OrbitControls binds its own listener directly to
       the inner <canvas>, a descendant of viewport, in the bubble
       phase; capture always resolves on ancestors before ANY listener
       on the target runs, bubble or capture, so this is the one
       ordering that lets an ancestor actually pre-empt OrbitControls
       rather than losing the race to it. Ctrl/Cmd+middle-mouse (not
       plain middle-mouse) is the 3D-specific trigger for board-pan,
       deliberately leaving plain middle-mouse-over-the-viewport free
       for OrbitControls' own dolly/zoom, a real, professional-
       3D-viewport convention worth keeping, not just an oversight. */
    viewport.addEventListener('mousedown', function(e) {
      if (isMouseNav(e, 'pan') || ((e.ctrlKey || e.metaKey) && e.button === 1)) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.startExternalPan) {
          KanvazCanvas.startExternalPan(e.clientX, e.clientY);
        }
      }
    }, true);
    viewport.addEventListener('mousedown', function(e) {
      /* Stopping propagation here blocks world's delegated handler from
         ever seeing this mousedown, which would otherwise also skip the
         select/bring-to-front it normally does before deciding whether
         to drag — replicate just that part directly so clicking into
         the viewport (nearly the whole card) still selects it like
         clicking anywhere else on a card does, it just never starts a
         board-level card drag. OrbitControls' own listener is bound
         directly to the canvas (a descendant of viewport) and always
         gets this same mousedown first, before it bubbles up here. */
      selectCard(card.id);
      bringToFront(card.id);
      e.stopPropagation();
    });
    viewport.addEventListener('wheel', function(e) { e.stopPropagation(); });
    el.appendChild(viewport);

    var canvas = document.createElement('canvas');
    canvas.className = 'model3d-canvas';
    viewport.appendChild(canvas);

    var toolbar = document.createElement('div');
    toolbar.className = 'model3d-toolbar';
    /* Same fix as viewport above — a mousedown that lands on the
       toolbar's own background (its padding/gaps between buttons, not
       a button itself — each button already stops propagation
       individually) would otherwise still fall through to world's
       delegated handler and start a card drag. */
    toolbar.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    el.appendChild(toolbar);

    /* v8.x fix: found while auditing card UI for weak spots — every
       other annotatable card type (image/gif, video, audio) gets this
       "N annotations" badge; 3D model cards never did, an oversight
       from v7.4.0. Annotating a 3D card already worked regardless
       (KanvazAnnotate.activate() lazily attaches its own overlay by
       card id, not dependent on this badge existing) — this only adds
       the missing visual indicator, synchronously like the other card
       types do, not gated on the model finishing its async load. */
    buildAnnotationDot(el, card);

    loadThreeJs().then(function(three) {
      if (!document.body.contains(el)) return; /* card deleted while loading */
      var THREE = three.THREE;

      var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(KanvazPreviewQuality.pixelRatioFor(currentPreviewQuality(card), window.devicePixelRatio || 1));

      var scene = new THREE.Scene();
      if (card.bgColor) scene.background = new THREE.Color(card.bgColor);

      var camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);

      /* Three lights read a model far better than one: sky and ground fill, a key from the front right, a softer fill from the
         left, and a rim from behind that outlines the shape against the background. */
      scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 0.9));
      var keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
      keyLight.position.set(3, 5, 4);
      scene.add(keyLight);
      var fillLight = new THREE.DirectionalLight(0xbcd0ff, 0.55);
      fillLight.position.set(-4, 2, 3);
      scene.add(fillLight);
      var rimLight = new THREE.DirectionalLight(0xffffff, 0.7);
      rimLight.position.set(-2, 3, -5);
      scene.add(rimLight);

      /* Lighting presets: Studio (the default three light setup), Soft (even and gentle) and Flat (no shading, for reading colours). */
      var LIGHTING = { studio: [0.9, 1.5, 0.55, 0.7], soft: [1.5, 0.7, 0.5, 0.3], flat: [2.6, 0.0, 0.0, 0.0] };
      var hemiLight = null;
      for (var hl = 0; hl < scene.children.length; hl++) { if (scene.children[hl].isHemisphereLight) hemiLight = scene.children[hl]; }
      function setLighting(name, persist) {
        var v = LIGHTING[name] || LIGHTING.studio;
        if (hemiLight) hemiLight.intensity = v[0];
        keyLight.intensity = v[1]; fillLight.intensity = v[2]; rimLight.intensity = v[3];
        card.lighting = LIGHTING[name] ? name : 'studio';
        renderFrame();
        if (persist) { KanvazApp.markDirty(); KanvazHistory.push(); emitCardEvent('cardUpdate', card); }
      }
      setLighting(card.lighting, false);
      var controls = new three.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = false; /* render-on-demand, not a continuous loop, see 'change' handler below */
      controls.screenSpacePanning = true;

      var matcapTex = buildMatcapTexture(THREE);
      var root = null;
      var mixer = null;
      var clip = null;
      var clips = null; /* every AnimationClip the file carries, for the clip picker */
      var action = null;
      var isPlaying = false;
      var rafId = null;
      var clock = new THREE.Timer(); /* THREE.Clock is deprecated as of r186 */
      var disposed = false;

      function sizeToCard() {
        var w = Math.max(1, viewport.clientWidth);
        var h = Math.max(1, viewport.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }

      var contextLost = false;
      var turntableOn = false;
      function renderFrame() {
        if (disposed || contextLost) return;
        renderer.render(scene, camera);
      }

      function animateLoop() {
        if (disposed) return;
        clock.update();
        var delta = clock.getDelta();
        if (mixer && isPlaying) mixer.update(delta);
        if (turntableOn) controls.update(delta);   /* delta-based, so the spin is the same on a 60 and a 144 Hz screen */
        renderFrame();
        updateAnimUI(); /* no-ops until buildAnimationControls() exists — safe even before a model with clips has loaded */
        if (isPlaying || turntableOn) {
          rafId = requestAnimationFrame(animateLoop);
        } else {
          rafId = null;
        }
      }

      function startLoopIfPlaying() {
        if ((isPlaying || turntableOn) && rafId === null) {
          clock.update(); /* re-baseline so resuming doesn't jump the clip forward by the idle gap */
          rafId = requestAnimationFrame(animateLoop);
        }
      }

      controls.addEventListener('change', function() {
        if (!isPlaying && !turntableOn) renderFrame();   /* the loop already draws while the turntable runs */
      });

      /* v8.x polish item: persist camera orbit position across saves/
         reloads, previously deliberate v7.4.0 scope ("every load
         reframes to a default view"), revisited now that 3D is this
         line's flagship identity rather than a launch-scope footnote.
         Saved on OrbitControls' own 'end' event (fires once per
         orbit/pan/zoom gesture, not per mousemove frame like 'change'
         does) — same one-history-entry-per-gesture convention
         setRenderMode/setBgColor above already use, not a new pattern.
         Plain objects, not THREE.Vector3 instances, since card state
         has to survive a full JSON serialise/deserialise round-trip
         through the .kanvaz save format. */
      controls.addEventListener('end', function() {
        card.cameraPosition = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
        card.cameraTarget   = { x: controls.target.x, y: controls.target.y, z: controls.target.z };
        KanvazApp.markDirty();
        KanvazHistory.push();
      });

      var resizeObserver = new ResizeObserver(function() {
        sizeToCard();
        renderFrame();
      });
      resizeObserver.observe(viewport);

      /* Registered as early as possible (everything it touches — renderer,
         controls, matcapTex, resizeObserver — already exists at this
         point) so that if ANYTHING later in this setup throws (toolbar
         construction, the model load call, etc.), the outer .catch()'s
         disposeModel3D() call actually has something to release instead
         of leaking whatever got created before the throw. root/rafId are
         read live at dispose-time via closure, so registering before
         either is assigned is safe. */
      model3dInstances[card.id] = {
        dispose: function() {
          disposed = true;
          closeModel3DMenuIfOwnedBy(el);
          isPlaying = false;
          if (rafId !== null) cancelAnimationFrame(rafId);
          resizeObserver.disconnect();
          controls.dispose();
          if (root) disposeModel3DScene(root);
          matcapTex.dispose();
          renderer.dispose();
          /* free the GPU context now instead of waiting for garbage collection:
             the browser allows only about 16 live WebGL contexts */
          try { renderer.forceContextLoss(); } catch (e) { /* already lost */ }
        }
      };

      /* ── Toolbar: view mode picker + camera view ──
         One button that opens a grouped list (Shading / Topology / Surface /
         Texture) instead of a row of buttons: thirteen modes do not fit a
         card-wide strip. Modes with nothing to show for this model are
         greyed with the reason. */
      var modeAvail = null;
      var modeBtn = document.createElement('button');
      modeBtn.className = 'model3d-mode-btn model3d-mode-picker';
      function setActiveModeButton(mode) {
        var list = KanvazModel3DModes.list();
        var label = 'Shaded';
        for (var i = 0; i < list.length; i++) if (list[i][0] === mode) label = list[i][1];
        modeBtn.textContent = label + ' \u25be';
        modeBtn.title = 'Change how this model is drawn (shaded, wireframe, normals, UV grid, textures...)';
      }
      function setRenderMode(mode, persist) {
        if (disposed) return;
        card.renderMode = mode;
        if (root) applyRenderMode(THREE, root, mode, matcapTex);
        setActiveModeButton(mode);
        renderFrame();
        if (persist) {
          KanvazApp.markDirty();
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
        }
      }
      modeBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        var list = KanvazModel3DModes.list(), items = [], group = null;
        for (var i = 0; i < list.length; i++) {
          (function(row) {
            if (row[3] !== group) { group = row[3]; items.push({ header: group }); }
            var av = modeAvail && modeAvail[row[0]];
            items.push({
              label: row[1], title: (av && !av.ok) ? av.reason : row[2],
              active: (card.renderMode || 'normal') === row[0],
              disabled: !!(av && !av.ok),
              run: function() { setRenderMode(row[0], true); }
            });
          })(list[i]);
        }
        openModel3DMenu(modeBtn, items);
      });
      modeBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });
      var modeGroup = document.createElement('div');
      modeGroup.className = 'model3d-mode-group';
      modeGroup.appendChild(modeBtn);
      var viewBtn = document.createElement('button');
      viewBtn.className = 'model3d-mode-btn model3d-mode-picker';
      viewBtn.textContent = 'View \u25be';
      viewBtn.title = 'Camera: front, back, left, right, top, bottom, turntable';
      viewBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });
      modeGroup.appendChild(viewBtn);
      toolbar.appendChild(modeGroup);

      /* ── Toolbar: background color + reset view ──
         Kanvaz's own color picker (colorpicker.js) instead of a native
         <input type="color">, same reasoning as the color-card swatch
         and the annotation toolbar's custom-color button. */
      function setBgColor(hex, persist) {
        scene.background = new THREE.Color(hex);
        bgSwatch.style.background = hex;
        renderFrame();
        if (persist) {
          card.bgColor = hex;
          KanvazApp.markDirty();
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
        }
      }

      var bgSwatch = document.createElement('button');
      bgSwatch.className = 'model3d-bg-swatch';
      bgSwatch.title = 'Background color';
      bgSwatch.style.background = card.bgColor || '#1c1c22';
      bgSwatch.addEventListener('click', function(e) {
        e.stopPropagation();
        var rect = bgSwatch.getBoundingClientRect();
        KanvazColorPicker.open(rect.left, rect.bottom + 6, card.bgColor || '#1c1c22', {
          onChange: function(hex) { setBgColor(hex, false); },
          onCommit: function(hex) { setBgColor(hex, true); }
        });
      });
      bgSwatch.addEventListener('mousedown', function(e) { e.stopPropagation(); });
      toolbar.appendChild(bgSwatch);

      /* Saves where the camera is (the OrbitControls 'end' handler does this for
         mouse gestures; Reset view, presets and the turntable move it too). */
      function persistCamera(withHistory) {
        card.cameraPosition = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
        card.cameraTarget   = { x: controls.target.x, y: controls.target.y, z: controls.target.z };
        KanvazApp.markDirty();
        if (withHistory) KanvazHistory.push();
      }
      function resetCamera() {
        if (disposed || !root) return;
        frameModel3DCamera(THREE, root, camera, controls);
        renderFrame();
        persistCamera(true);
      }

      /* Camera presets a modeler expects: the six orthogonal directions
         (front looks down -Z, the way glTF/Blender exports face), framed the
         same way "Reset view" frames the model. Perspective camera, so these
         are the straight-on views, not a true orthographic projection. */
      var VIEW_DIRS = {
        front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0],
        top: [0, 1, 0.0001], bottom: [0, -1, 0.0001]
      };
      function setViewPreset(name) {
        if (disposed || !root || !VIEW_DIRS[name]) return;
        var box = new THREE.Box3().setFromObject(root);
        if (!isFiniteBox(box)) return;
        var size = box.getSize(new THREE.Vector3());
        var center = box.getCenter(new THREE.Vector3());
        var maxDim = Math.max(size.x, size.y, size.z) || 1;
        var dist = (maxDim / 2) / Math.tan(camera.fov * (Math.PI / 180) / 2) * 1.6;
        var d = VIEW_DIRS[name];
        camera.position.set(center.x + d[0] * dist, center.y + d[1] * dist, center.z + d[2] * dist);
        camera.up.set(0, 1, 0);
        controls.target.copy(center);
        fitClipPlanes(THREE, root, camera);
        controls.update();
        renderFrame();
        persistCamera(true);
      }
      function setTurntable(on) {
        if (disposed) return;
        var was = turntableOn;
        turntableOn = !!on;
        controls.autoRotate = turntableOn;
        controls.autoRotateSpeed = 2.0;
        if (turntableOn) startLoopIfPlaying(); else { renderFrame(); if (was) persistCamera(false); }
        /* the Properties checkbox must follow (it goes stale when a grab stops the turntable) */
        if (was !== turntableOn && typeof KanvazProperties !== 'undefined' && KanvazProperties.isSectionVisible && KanvazProperties.isSectionVisible() && KanvazProperties.refresh) KanvazProperties.refresh();
      }
      /* Grabbing the model stops the turntable, like every 3D viewer. */
      controls.addEventListener('start', function() { if (turntableOn) setTurntable(false); });

      viewBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        var items = [{ header: 'Camera' }];
        var views = [['Perspective (frame all)', null], ['Front', 'front'], ['Back', 'back'], ['Left', 'left'], ['Right', 'right'], ['Top', 'top'], ['Bottom', 'bottom']];
        for (var vi = 0; vi < views.length; vi++) {
          (function(v) { items.push({ label: v[0], run: function() { if (v[1]) setViewPreset(v[1]); else resetCamera(); } }); })(views[vi]);
        }
        items.push({ header: 'Presentation' });
        items.push({ label: 'Turntable', active: turntableOn, title: 'Slowly rotate the model; grab it to stop', run: function() { setTurntable(!turntableOn); } });
        openModel3DMenu(viewBtn, items);
      });

      /* If a view's shader fails to compile on this GPU, drop back to Shaded
         with a message rather than leaving a blank card. */
      var shaderFallbackDone = false;
      renderer.debug.onShaderError = function() {
        if (shaderFallbackDone || (card.renderMode || 'normal') === 'normal') return;
        shaderFallbackDone = true;
        setTimeout(function() {
          if (disposed) return;
          setRenderMode('normal', true);
          KanvazUI.toast('That view is not available for this model on this graphics card, back to Shaded.', 'warning');
          shaderFallbackDone = false;
        }, 0);
      };

      /* A lost WebGL context (GPU reset, too many 3D cards, driver hiccup) used
         to leave the card blank for good. preventDefault() lets the browser
         restore it, and three.js re-uploads everything when it does. */
      var lostNote = document.createElement('div');
      lostNote.className = 'model3d-lost-note';
      lostNote.textContent = 'Restoring 3D view\u2026';
      lostNote.style.display = 'none';
      viewport.appendChild(lostNote);
      canvas.addEventListener('webglcontextlost', function(e) {
        e.preventDefault();
        contextLost = true;
        lostNote.style.display = '';
      });
      canvas.addEventListener('webglcontextrestored', function() {
        contextLost = false;
        lostNote.style.display = 'none';
        renderFrame();
      });

      /* Exposed on the same per-card registry dispose() already lives
         on, so the Properties panel can drive this exact card's own
         toolbar controls (getModel3DControls() below) instead of a
         second, separate notion of "what mode/background is this
         card" that could drift from what's actually rendering. */
      model3dInstances[card.id].setRenderMode  = function(mode) { setRenderMode(mode, true); };
      /* Live re-apply when Settings' global preview quality (or this card's
         own Properties override) changes — see applyPreviewQuality() near
         model3dInstances' own declaration, and preview-quality.js. */
      model3dInstances[card.id].applyPreviewQuality = function() {
        if (disposed) return;
        renderer.setPixelRatio(KanvazPreviewQuality.pixelRatioFor(currentPreviewQuality(card), window.devicePixelRatio || 1));
        renderFrame();
      };
      /* Split the same way the on-card swatch's own input/change split
         already is: previewBgColor for live drag feedback (no history
         entry per tick), setBgColor for the final committed value. A
         single always-persisting setter here would push a new undo
         entry on every drag tick while dragging the picker. */
      model3dInstances[card.id].setLighting    = function(name) { setLighting(name, true); };
      model3dInstances[card.id].previewBgColor = function(hex) { setBgColor(hex, false); };
      model3dInstances[card.id].setBgColor     = function(hex) { setBgColor(hex, true); };
      model3dInstances[card.id].resetCamera    = resetCamera;
      model3dInstances[card.id].setViewPreset  = setViewPreset;
      model3dInstances[card.id].setTurntable   = setTurntable;
      model3dInstances[card.id].getTurntable   = function() { return turntableOn; };
      model3dInstances[card.id].getModeAvailability = function() { return modeAvail; };

      /* Animation clip picker + read-only model statistics (Properties,
         3D View). getClips() is empty for a model with no animation. */
      function getClipList() {
        var out = [];
        if (!clips) return out;
        for (var ci = 0; ci < clips.length; ci++) {
          out.push({ index: ci, name: clips[ci].name || ('Clip ' + (ci + 1)), duration: clips[ci].duration });
        }
        return out;
      }
      function setClip(index, persist) {
        if (!mixer || !clips || !clips[index]) return;
        mixer.stopAllAction();
        clip = clips[index];
        action = mixer.clipAction(clip);
        action.reset();
        action.play();
        action.paused = !isPlaying;
        card.animationClip = index;
        mixer.update(0);
        updateAnimUI();
        startLoopIfPlaying();
        renderFrame();
        if (persist) {
          KanvazApp.markDirty();
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
        }
      }
      model3dInstances[card.id].getClips     = getClipList;
      model3dInstances[card.id].getClipIndex = function() { return clips ? clips.indexOf(clip) : -1; };
      model3dInstances[card.id].setClip      = function(i) { setClip(i, true); };
      model3dInstances[card.id].getStats     = function() { return root ? model3dStats(THREE, root) : null; };

      var resetBtn = document.createElement('button');
      resetBtn.className = 'model3d-reset-btn';
      resetBtn.title = 'Reset view';
      resetBtn.textContent = '⟲';
      resetBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        resetCamera();
      });
      resetBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });
      toolbar.appendChild(resetBtn);

      /* ── Animation play/pause + scrub (only added once we know the
         model actually has clips — see onLoad below) ── */
      var animScrub = null;
      var animPlayBtn = null;
      var animTrack = null;
      var animFill = null;
      var animTimeEl = null;

      function buildAnimationControls() {
        animScrub = document.createElement('div');
        animScrub.className = 'video-scrub model3d-anim-scrub';

        animPlayBtn = document.createElement('button');
        animPlayBtn.className = 'media-play-btn';
        animPlayBtn.style.cssText = 'background:none;border:none;cursor:pointer;color:var(--color-text-2);padding:0;display:flex;align-items:center;';
        animPlayBtn.innerHTML = isPlaying ? PAUSE_ICON : PLAY_ICON;
        animPlayBtn.title = 'Play/Pause animation';
        animPlayBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          isPlaying = !isPlaying;
          if (action) action.paused = !isPlaying;
          animPlayBtn.innerHTML = isPlaying ? PAUSE_ICON : PLAY_ICON;
          startLoopIfPlaying();
          if (!isPlaying) renderFrame();
          card.animationPlaying = isPlaying;
          KanvazApp.markDirty();
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
        });
        animPlayBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });

        animTrack = document.createElement('div');
        animTrack.className = 'scrub-bar';
        animFill = document.createElement('div');
        animFill.className = 'scrub-fill';
        animTrack.appendChild(animFill);
        animTrack.addEventListener('mousedown', function(e) {
          e.stopPropagation();
          scrubToClientX(e.clientX);
          var onMove = function(ev) { scrubToClientX(ev.clientX); };
          var onUp = function() {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
          };
          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });

        function scrubToClientX(clientX) {
          if (!action || !clip) return;
          var rect = animTrack.getBoundingClientRect();
          var pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          action.time = pct * clip.duration;
          action.paused = true;
          isPlaying = false;
          animPlayBtn.innerHTML = PLAY_ICON;
          if (mixer) mixer.update(0);
          renderFrame();
          updateAnimUI();
          card.animationPlaying = false;
          KanvazApp.markDirty();
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
        }

        animTimeEl = document.createElement('span');
        animTimeEl.className = 'scrub-time';
        animTimeEl.textContent = '0:00';

        animScrub.appendChild(animPlayBtn);
        animScrub.appendChild(animTrack);
        animScrub.appendChild(animTimeEl);
        /* In the hover strip under the card, not over the viewport (see the
           .model3d-anim-scrub rule in main.css). */
        toolbar.appendChild(animScrub);
      }

      function updateAnimUI() {
        if (!action || !clip || !animFill) return;
        var t = action.time % clip.duration;
        var pct = clip.duration ? (t / clip.duration) * 100 : 0;
        animFill.style.width = pct + '%';
        animTimeEl.textContent = KanvazMedia.formatTime(t) + ' / ' + KanvazMedia.formatTime(clip.duration);
      }


      loadModelIntoScene(card, three, function(loadedRoot, animations) {
        if (disposed) return;
        root = loadedRoot;
        scene.add(root);
        applyRenderMode(THREE, root, card.renderMode || 'normal', matcapTex);
        modeAvail = KanvazModel3DModes.availability(root);
        setActiveModeButton(card.renderMode || 'normal');
        sizeToCard();
        /* Restore a saved camera position/target if this card has one
           (see the OrbitControls 'end' listener above), only on first
           load, never overriding a fresh frameModel3DCamera() call that
           a real geometry change (a relink, a format-changed reload)
           should still get. "Reset view" (resetCamera(), below) always
           re-frames regardless of what's saved, by design, this is
           the only place the saved position is ever actually restored. */
        if (card.cameraPosition && card.cameraTarget) {
          camera.position.set(card.cameraPosition.x, card.cameraPosition.y, card.cameraPosition.z);
          controls.target.set(card.cameraTarget.x, card.cameraTarget.y, card.cameraTarget.z);
          fitClipPlanes(THREE, root, camera);
          controls.update();
        } else {
          frameModel3DCamera(THREE, root, camera, controls);
        }

        if (animations && animations.length) {
          /* Every clip is kept; the picker in Properties (3D View) switches
             between them and the choice is saved on the card
             (card.animationClip). A saved index that no longer exists
             (file relinked to a model with fewer clips) falls back to 0. */
          clips = animations;
          mixer = new THREE.AnimationMixer(root);
          var startClip = (typeof card.animationClip === 'number' && card.animationClip >= 0 && card.animationClip < clips.length) ? card.animationClip : 0;
          clip = clips[startClip];
          action = mixer.clipAction(clip);
          action.play();
          isPlaying = !!card.animationPlaying;
          action.paused = !isPlaying;
          buildAnimationControls();
          if (clips.length > 1 && animTimeEl) {
            animTimeEl.title = clips.length + ' animation clips. Choose one in Properties, 3D View.';
          }
          updateAnimUI();
          startLoopIfPlaying();
        }

        el.classList.remove('card-model3d-loading');
        clearLoadingState(el);
        renderFrame();

        /* The Properties panel's 3D View section needs this viewer's
           controls, which only exist now (Three.js loads asynchronously).
           If the panel was drawn for this card before that — right after a
           drop, or straight after an undo/redo rebuilt the card — it has no
           3D section until something re-renders it. */
        if (typeof KanvazProperties !== 'undefined' && KanvazProperties.isSectionVisible && KanvazProperties.isSectionVisible() &&
            KanvazProperties.refresh && !document.querySelector('.prop-add-form')) {
          /* Not refreshPropertiesIfOpen(): that skips a card that is not the
             current selection, and undo/redo clears the selection while the
             panel keeps showing the card it was on. */
          KanvazProperties.refresh();
        }

        /* Capture a thumbnail for Map View right after this first real
           frame — camera is already correctly framed (restored or
           frameModel3DCamera()'d above) and render() just ran
           synchronously, so the WebGL drawing buffer still holds this
           frame even without preserveDrawingBuffer (only safe because
           this read happens in the same task, before any clear/swap). */
        try {
          var thumbCanvas = document.createElement('canvas');
          thumbCanvas.width = 160;
          thumbCanvas.height = 120;
          var thumbCtx = thumbCanvas.getContext('2d');
          thumbCtx.drawImage(renderer.domElement, 0, 0, renderer.domElement.width, renderer.domElement.height, 0, 0, 160, 120);
          model3DThumbCache[card.id] = thumbCanvas.toDataURL('image/jpeg', 0.72);
        } catch (thumbErr) { /* best-effort only, a lost/tainted WebGL context shouldn't break the card itself */ }
      }, function(err) {
        console.warn('[Kanvaz] 3D model load failed:', err);
        clearLoadingState(el);
        el.classList.remove('card-model3d-loading');
        viewport.style.display = 'none';
        toolbar.style.display = 'none';
        showMediaError(el, card, 'Could not load this 3D model, the file may be corrupt, or (for .gltf) reference external files Kanvaz can\'t reach.');
      });
    }).catch(function(e) {
      console.error('[Kanvaz] Three.js failed to load:', e);
      clearLoadingState(el);
      el.classList.remove('card-model3d-loading');
      /* Bug fix: if something threw partway through the .then() callback
         above (e.g. WebGLRenderer construction failing because the board
         already has enough live 3D cards to hit Chromium's WebGL context
         limit — a real risk given multiple idle 3D cards are an explicit
         supported case here), the renderer/controls/matcap texture that
         DID get created before the throw would otherwise never be
         disposed. disposeModel3D() is a safe no-op if registration never
         got that far. */
      disposeModel3D(card.id);
      showMediaError(el, card, 'Could not initialize the 3D viewer.');
    });
  }

  /* ── Card bar (name + metadata + type pill) ──
     Redesign v1 Phase 3 (card visual polish) — rebuilt as an always-
     visible two-line footer (name, then at-a-glance metadata) plus one
     consistently-styled type pill, matching the design reference. Used
     to be a single hover-only row of small, per-type-colored badges
     crammed next to a monospace filename. */

  var CARD_TYPE_LABELS = {
    image: 'Image', gif: 'GIF', video: 'Video', audio: 'Audio',
    note: 'Note', text: 'Text', color: 'Color', url: 'URL',
    file: 'File', model3d: '3D'
  };

  function getCardTypeLabel(card) {
    return CARD_TYPE_LABELS[card.type] || (card.type || '').toUpperCase();
  }

  /* Metadata line under the name. Image/video leave it blank here and
     fill it in asynchronously once their real data is known (see
     buildImageCard's onload / buildVideoCard's onloadedmetadata,
     targeting .card-bar-meta directly) — mirrors the old dims/duration
     badges' own timing, just writing into one shared element now
     instead of a dedicated badge each. */
  function getCardMetaText(card) {
    if (card.type === 'note') {
      var len = (card.text || '').length;
      return len + (len === 1 ? ' char' : ' chars');
    }
    /* Color's title IS the hex value (see commitColorChange — card.name
       is set to the hex string itself), and the swatch dot next to the
       title already shows it visually too — repeating it a third time
       on the meta line would be pure redundancy, not information. */
    if (card.type === 'color') return '';
    if (card.type === 'url') return card.url || '';
    if (card.type === 'file') {
      if (!card.path) return '';
      var parts = card.path.split(/[\\/]/);
      return parts[parts.length - 1];
    }
    if (card.type === 'model3d') return card.modelFormat ? card.modelFormat.toUpperCase() : '';
    return '';
  }

  function buildCardBar(el, card) {
    var bar = document.createElement('div');
    bar.className = 'card-bar';

    var info = document.createElement('div');
    info.className = 'card-bar-info';

    var titleRow = document.createElement('div');
    titleRow.className = 'card-bar-title-row';

    if (card.sharedId) {
      var sharedIcon = document.createElement('span');
      sharedIcon.className = 'card-bar-shared-icon';
      sharedIcon.title = 'Shared across boards, editing it here updates every board it appears on';
      sharedIcon.textContent = '⛓';
      titleRow.appendChild(sharedIcon);
    }

    if (card.type === 'color') {
      var swatch = document.createElement('span');
      swatch.className = 'card-bar-color-swatch';
      swatch.style.background = card.color || '#9D7FFF';
      titleRow.appendChild(swatch);
    }

    titleRow.appendChild(buildNameSpan(card, el));
    info.appendChild(titleRow);

    var meta = document.createElement('div');
    meta.className = 'card-bar-meta';
    meta.textContent = getCardMetaText(card);
    info.appendChild(meta);

    bar.appendChild(info);

    var pill = document.createElement('span');
    pill.className = 'card-type-pill';
    pill.textContent = getCardTypeLabel(card);
    bar.appendChild(pill);

    el.appendChild(bar);
  }

  /* ── Rename (4.7.0) ──
     Board View's own equivalent of Map View's startRenameNode. Shared
     with buildCardBar's initial render so the "what does the name label
     actually show" logic (note-preview substitution) lives in exactly
     one place — building it twice risked the two copies drifting apart
     the first time either one changed. */
  function buildNameSpan(card, el) {
    var name = document.createElement('span');
    name.className = 'card-bar-title ellipsis';
    if (card.type === 'note') {
      /* Preview the note's own text instead of the generic "Note" name,
         once there's something to show, kept in sync live by the
         'input' listener in buildNoteCard. */
      var notePreview = (card.text || '').trim();
      name.textContent = notePreview
        ? (notePreview.length > 20 ? notePreview.slice(0, 20) + '…' : notePreview)
        : (card.name || 'Note');
    } else {
      name.textContent = card.name;
    }
    name.title = 'Double-click to rename';
    name.addEventListener('dblclick', function(e) {
      e.stopPropagation();
      startRenameCard(card.id);
    });
    return name;
  }

  /* Single-arg, same shape as Map View's startRenameNode(refId) — looks
     its own element up rather than requiring the caller to have one
     handy, so the context-menu "Rename" action (app.js) can call this
     exactly like every other id-only card action. */
  function startRenameCard(id) {
    var card = cards[id];
    var el = document.getElementById(id);
    if (!card || !el) return;
    var nameEl = el.querySelector('.card-bar-title');
    if (!nameEl) {
      /* A text card and a frame have no name row: what is written in them is the name. Rename starts editing that text. */
      var body = el.querySelector('.rich-body') || el.querySelector('textarea.text-body');
      if (!body) return;
      if (body.tagName === 'TEXTAREA') { body.readOnly = false; body.focus(); body.select(); return; }
      body.contentEditable = 'true';
      body.focus();
      var all = document.createRange(); all.selectNodeContents(body);
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(all);
      return;
    }
    var nameParent = nameEl.parentNode;

    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'card-bar-title-input';
    input.value = card.name || '';

    /* Notes and text cards keep their name row hidden. Show it while renaming, or Rename types into a box nobody can see. */
    el.classList.add('renaming');
    nameParent.replaceChild(input, nameEl);
    input.focus();
    input.select();

    var done = false;
    function finish(commit) {
      if (done) return;
      done = true;
      var val = input.value.trim();
      if (commit && val && val !== card.name) {
        /* updateCardData rebuilds the whole card element (including a
           fresh card-bar via buildCardBar), so the input is already
           gone by the time this returns — nothing left to clean up. */
        updateCardData(id, { name: val });
        return;
      }
      /* Cancelled, empty, or unchanged — updateCardData never ran, so
         the input is still sitting in the live DOM. Swap it back for a
         label ourselves using the exact same builder buildCardBar used,
         not a second copy of its display logic. */
      if (input.parentNode) input.parentNode.replaceChild(buildNameSpan(card, el), input);
    }

    /* Same reasoning as Map View's rename input: stop these from
       reaching the card's own mousedown (drag-start) / dblclick
       (nothing bound today, but future-proof) handlers. */
    input.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    input.addEventListener('dblclick',  function(e) { e.stopPropagation(); });
    input.addEventListener('keydown', function(e) {
      e.stopPropagation();
      if (e.key === 'Enter')  { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', function() { finish(true); });
  }

  /* ── Tag chips (inline editing) ── */

  /* v5.2.0 — recently-used tags, most-recent first, for one-click re-add
     without typing anything first (see updateDropdown() below). Session-
     scoped only (in-memory, not written to settings.json or the board
     file) — a deliberate, smaller scope than persisting across restarts,
     since the real pain point this solves is re-tagging many cards in
     one sitting, not remembering tags from a week ago. */
  var recentTags = [];
  var RECENT_TAGS_MAX = 8;

  function noteRecentTag(tag) {
    var idx = recentTags.indexOf(tag);
    if (idx !== -1) recentTags.splice(idx, 1);
    recentTags.unshift(tag);
    if (recentTags.length > RECENT_TAGS_MAX) recentTags.length = RECENT_TAGS_MAX;
  }

  function collectAllTags() {
    var allTags = {};
    for (var id in cards) {
      var c = cards[id];
      if (c.tags && c.tags.length) {
        for (var t = 0; t < c.tags.length; t++) {
          allTags[c.tags[t]] = true;
        }
      }
    }
    return Object.keys(allTags).sort();
  }

  /* ── Pin indicator ── */

  function buildPinIndicator(el) {
    var pin = document.createElement('div');
    pin.className = 'card-pin';
    el.appendChild(pin);
  }

  /* ── Resize handles — pure DOM markers, no listeners (delegated) ── */

  function buildResizeHandles(el) {
    /* 9.9.0: every offset is expressed against the exact size the CSS
       uses, so a handle stays centered on the card edge at every size
       instead of only at the one a fixed pixel value happened to match.
       Corners are clamp(14px,3.6cqw,22px) squares (half offset), edge
       bars are 4px across by clamp(16px,4cqw,26px) along (half of the
       long side, plus half of the 4px bar across). Centering transforms
       live in main.css next to each data-handle, not inline, so hover and
       drag scaling can grow a handle without losing its centering. */
    var HANDLE_SIZE = 'clamp(14px, 3.6cqw, 22px)';
    var EDGE_LENGTH = 'clamp(16px, 4cqw, 26px)';
    var HALF_OFFSET = 'calc(' + HANDLE_SIZE + ' * -0.5)';
    var EDGE_OFFSET = 'calc(' + EDGE_LENGTH + ' * -0.5)';
    var BAR_OFFSET = '-2px';
    var positions = [
      { name: 'tl', style: 'top:' + HALF_OFFSET + ';left:' + HALF_OFFSET + ';cursor:nw-resize;' },
      { name: 'tc', style: 'top:' + EDGE_OFFSET + ';left:50%;cursor:n-resize;' },
      { name: 'tr', style: 'top:' + HALF_OFFSET + ';right:' + HALF_OFFSET + ';cursor:ne-resize;' },
      { name: 'ml', style: 'top:50%;left:' + BAR_OFFSET + ';cursor:w-resize;' },
      { name: 'mr', style: 'top:50%;right:' + BAR_OFFSET + ';cursor:e-resize;' },
      { name: 'bl', style: 'bottom:' + HALF_OFFSET + ';left:' + HALF_OFFSET + ';cursor:sw-resize;' },
      { name: 'bc', style: 'bottom:' + EDGE_OFFSET + ';left:50%;cursor:s-resize;' },
      { name: 'br', style: 'bottom:' + HALF_OFFSET + ';right:' + HALF_OFFSET + ';cursor:se-resize;' }
    ];

    for (var i = 0; i < positions.length; i++) {
      var h = document.createElement('div');
      h.className = 'resize-handle';
      h.style.cssText += positions[i].style;
      h.dataset.handle = positions[i].name;
      el.appendChild(h);
    }
  }

  /* ── Select ── */

  function selectCard(id) {
    /* Plain click/drag/create always collapses a prior multi-selection
       down to just this one card, same as clicking one of several
       highlighted rows in a file browser. Ctrl/Cmd-click
       (toggleCardInSelection) and canvas.js's marquee/rubber-band drag
       both grow or shrink a selection instead of calling this; the
       world mousedown/contextmenu handlers also skip calling this
       entirely when the click lands on a card that's already part of
       the current multi-selection or a persistent group (Ctrl+G), so
       either survives a click on one of its own members. */
    if (multiSelectedIds.length > 1) {
      clearSelectionVisuals();
    } else if (selectedId && selectedId !== id) {
      var prev = document.getElementById(selectedId);
      if (prev) prev.classList.remove('selected');
    }
    selectedId = id;
    multiSelectedIds = [id];
    var el = document.getElementById(id);
    if (el) el.classList.add('selected');
    emitSelectionChange();
  }

  /* Remove the '.selected' class from every card currently wearing it,
     without touching selectedId/multiSelectedIds — callers update that
     state themselves right after. Shared by selectCard/selectAll/
     deselectAll/setMultiSelection so there's exactly one place that
     touches the DOM for this. */
  function clearSelectionVisuals() {
    var allEls = document.querySelectorAll('.card.selected');
    for (var i = 0; i < allEls.length; i++) {
      allEls[i].classList.remove('selected');
    }
  }

  /* Select an explicit set of cards (used after a bulk duplicate, so the
     newly-created copies become the new selection). Ids that no longer
     exist are skipped defensively. */
  function setMultiSelection(ids) {
    clearSelectionVisuals();
    var applied = [];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) {
        el.classList.add('selected');
        applied.push(ids[i]);
      }
    }
    multiSelectedIds = applied;
    selectedId = applied.length ? applied[applied.length - 1] : null;
    emitSelectionChange();
  }

  /* Ctrl/Cmd-click add-or-remove for building a specific multi-selection
     by hand (the click-driven counterpart to Select All). Starting from
     a single plain selection, the first Ctrl-click grows it to a group
     of two rather than just swapping which one card is selected. */
  function toggleCardInSelection(id) {
    var base = multiSelectedIds.length ? multiSelectedIds.slice() : (selectedId ? [selectedId] : []);
    var idx = base.indexOf(id);
    if (idx !== -1) {
      base.splice(idx, 1);
    } else {
      base.push(id);
    }
    setMultiSelection(base);
  }

  /* Returns every currently-selected id (length 0, 1, or many). This is
     the set that bulk-capable operations (delete, duplicate, pin, hide
     annotations, nudge) act on. Single-target features (Annotate,
     Connections inspector, Properties panel) should keep using
     getSelected() below, which returns just the one "primary" id, it
     doesn't make sense to pop open 40 Properties panels at once. */
  function getSelectedIds() {
    if (multiSelectedIds.length) return multiSelectedIds.slice();
    return selectedId ? [selectedId] : [];
  }

  /* Plain lookup by id, for callers outside this module that need to
     read a card's type/fields (e.g. app.js's context menu deciding which
     export-as-format items apply to a given selection) without their own
     copy of the cards{} map. Returns the live object, not a clone — same
     as every other accessor in this file. */
  function getCard(id) { return cards[id] || null; }

  /* ── Z-order ── */

  /* Issue 59: a card can be kept always in front of, or always behind, the other cards. The offset is far larger than any
     z counter, so Bring to Front and Send to Back only reorder cards inside the same group. */
  var PIN_OFFSET = 1000000;
  function zFor(card) {
    return card.stack === 'front' ? card.z + PIN_OFFSET : (card.stack === 'back' ? card.z - PIN_OFFSET : card.z);
  }
  function setCardStack(id, mode) {
    var card = cards[id];
    if (!card) return;
    if (mode !== 'front' && mode !== 'back') mode = null;
    if ((card.stack || null) === mode) return;
    card.stack = mode;
    if (!mode) delete card.stack;
    var el = document.getElementById(id);
    if (el) el.style.zIndex = zFor(card);
    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
  }

  function bringToFront(id) {
    var card = cards[id];
    if (!card) return;
    if (card.frame) return;   /* a frame stays behind the cards it holds */
    card.z = ++zCounter;
    var el = document.getElementById(id);
    if (el) el.style.zIndex = zFor(card);
  }

  /* ── Layers panel drag-to-reorder ──
     orderedIdsTopToBottom is the FULL new top-to-bottom order (as drawn
     in the Layers list) after a drag-drop. Reassigns z so that order is
     preserved exactly, without touching any card's z relative to
     something outside this list (there is nothing outside this list —
     getAllIds() is every card) and without colliding with zCounter's
     next value, so a subsequent bringToFront() still lands above
     everything. Unlike bringToFront (a lightweight, non-undoable
     selection-adjacent nudge), this is a real structural change users
     will expect to persist and undo, so it marks dirty and pushes
     history like sendToBack does. */
  function reorderLayers(orderedIdsTopToBottom) {
    var n = orderedIdsTopToBottom.length;
    for (var i = 0; i < n; i++) {
      var card = cards[orderedIdsTopToBottom[i]];
      if (!card) continue;
      card.z = zCounter + (n - i);
      var el = document.getElementById(card.id);
      if (el) el.style.zIndex = zFor(card);
    }
    zCounter += n;
    KanvazApp.markDirty();
    KanvazHistory.push();
  }

  /* ── Delete ── */

  function deleteCard(id) {
    var card = cards[id];
    if (!card) return;

    var confirmDel = false;
    if (typeof KanvazUI_Extended !== 'undefined') {
      var s = KanvazUI_Extended.getSettings();
      confirmDel = s && s.confirmDelete;
    }

    if (confirmDel) {
      KanvazUI.showDialog(
        'Delete card?',
        'Remove "' + card.name + '" from the canvas?',
        [
          { label: 'Delete', cls: 'danger', action: function() { doDelete(id); } },
          /* v8.x dialog-polish: 'primary' here drives showDialog()'s
             Enter-to-confirm focus onto the safe choice, not a visual
             preference, see the identical note on boards.js's own
             "Delete board?" dialog for the full reasoning. */
          { label: 'Cancel', cls: 'primary', action: function() {} }
        ]
      );
    } else {
      doDelete(id);
    }
  }

  /* Removes one card's DOM/annotate/connections/map state — no history
     push, no dirty flag, no empty-state/count refresh. Shared by the
     single-card path (doDelete) and the bulk path (deleteMultiple) so a
     multi-delete does exactly this work N times and the "finish up"
     bookkeeping (below) exactly once, instead of once per card. */
  function removeCardCore(id) {
    var card = cards[id];
    if (!card) return false;

    /* Pause any playing media before removing the DOM element.
       Audit fix: this used to only pause() — clearAll() (board switch/
       undo/redo) already learned that pause() alone leaves the decoder
       in limbo (uncollectable, and audible if unmuted) and fixed it with
       removeAttribute('src')+load(); single-card delete had the same gap
       and never got the same fix. Matched here so both delete paths
       release decoders the same way. */
    var el = document.getElementById(id);
    if (el) {
      var mediaEl = el.querySelector('video, audio');
      if (mediaEl) {
        mediaEl.pause();
        mediaEl.removeAttribute('src');
        mediaEl.load();
      }
      disposeModel3D(id);
      disposePdfPreview(id);
      el.parentNode.removeChild(el);
    }

    if (typeof KanvazAnnotate !== 'undefined') KanvazAnnotate.detach(id);

    /* Cascade-remove all connections involving this reference */
    if (typeof KanvazConnections !== 'undefined') {
      KanvazConnections.removeAllFor(id);
    }

    delete cards[id];
    if (multiSelectedIds.length) {
      var idx = multiSelectedIds.indexOf(id);
      if (idx !== -1) multiSelectedIds.splice(idx, 1);
    }
    if (selectedId === id) selectedId = null;
    emitCardEvent('cardDelete', card);
    return true;
  }

  /* Post-delete bookkeeping shared by the single and bulk paths. Picks
     a remaining card to auto-select (if any) so a keyboard-only bulk
     delete (Delete, Delete, Delete...) keeps working instead of going
     dead after the first one — without this, selectedId stays null and
     every subsequent Delete press is a no-op until the user clicks
     something again. Picks the most recently created remaining card
     (simple, predictable) rather than attempting spatial "nearest"
     selection. */
  function finishDelete() {
    if (!selectedId) {
      var remainingIds = Object.keys(cards);
      if (remainingIds.length) {
        selectCard(remainingIds[remainingIds.length - 1]);
      } else {
        multiSelectedIds = [];
        emitSelectionChange();
      }
    }

    /* Close inspector if it was showing a reference that's now gone */
    if (typeof KanvazInspector !== 'undefined' && KanvazInspector.isOpen()) {
      KanvazInspector.close();
    }

    updateEmptyState();
    updateCount();
    KanvazApp.markDirty();
    KanvazHistory.push();
    /* Unconditional, not folded into the selectCard()/emitSelectionChange()
       branch above: when the still-selected card ISN'T the one that got
       deleted, neither of those fire, and the Layers panel would keep
       showing a row for a card that no longer exists. */
    refreshLayersIfOpen();
  }

  function doDelete(id) {
    if (!removeCardCore(id)) return;
    finishDelete();
  }

  /* Public alias for doDelete() — deletes immediately, skipping the
     optional confirm-dialog gate deleteCard() applies for human
     misclicks. Meant for programmatic callers (the MCP Bridge official
     plugin's deleteCard tool is the reason this exists) where the
     caller's own action already WAS the deliberate confirmation, a
     blocking dialog only a human can see would hang an AI-driven
     request waiting for a click that will never come. Still lands in
     undo history exactly like a manual delete, so it's just as
     reversible either way. */
  function deleteCardImmediate(id) {
    if (!cards[id]) {
      console.error('[Kanvaz] deleteCardImmediate("' + id + '"), no card with that id, nothing deleted');
      return;
    }
    doDelete(id);
  }

  /* Deletes every id in the array with exactly one history push / dirty
     flag / count refresh at the end, instead of one per card — the same
     pattern generateTestCards() already uses for bulk creation. */
  function deleteMultiple(ids) {
    if (!ids || !ids.length) return;
    var deletedAny = false;
    for (var i = 0; i < ids.length; i++) {
      if (removeCardCore(ids[i])) deletedAny = true;
    }
    if (deletedAny) finishDelete();
  }

  /* Shortcut/menu entry point that's multi-select aware: deletes just
     one card (identical behavior to before, including the optional
     per-card confirm dialog) when a single card is selected, or all
     selected cards behind one confirm dialog when more than one is. */
  function deleteSelected() {
    var ids = getSelectedIds();
    if (!ids.length) return;
    if (ids.length === 1) { deleteCard(ids[0]); return; }

    var confirmDel = false;
    if (typeof KanvazUI_Extended !== 'undefined') {
      var s = KanvazUI_Extended.getSettings();
      confirmDel = s && s.confirmDelete;
    }

    if (confirmDel) {
      KanvazUI.showDialog(
        'Delete ' + ids.length + ' cards?',
        'Remove ' + ids.length + ' selected cards from the canvas?',
        [
          { label: 'Delete', cls: 'danger', action: function() { deleteMultiple(ids); } },
          { label: 'Cancel', cls: 'primary', action: function() {} }
        ]
      );
    } else {
      deleteMultiple(ids);
    }
  }

  /* ── Programmatic update (MCP Bridge / plugins) ──
     A generic partial-update entry point for callers that don't come
     through any of the specific hand-built UI mutators above (drag,
     resize, the note textarea, the color picker, ...). Rather than
     replicate each of those mutators' own surgical DOM patching for
     every possible field, this whitelists the fields a caller may set,
     mutates the card object, then rebuilds its DOM element from scratch
     via the same renderCard() every creation/deserialise path already
     uses — correct and simple, at the cost of being a full teardown/
     rebuild instead of an in-place patch (fine for an occasional
     programmatic edit; NOT what drag/resize should use, which is why
     they keep their own lighter-weight paths). */
  /* Kept in sync BY HAND with the zod `patch` schema in
     official-plugins/mcp-bridge/server.js's updateCard tool: that's a
     separate, standalone Node/ESM script with no way to import this
     array directly. Update both if this list ever changes.
     'properties' (4.5.0), the same custom key-value object the
     Properties panel (properties.js) edits in place; there's no
     dedicated get/set API for it, it's just a plain object field on
     the card, exactly like `tags`. If the Properties panel happens to
     be open for this exact card when a caller patches it this way,
     the panel's own DOM won't refresh until it's reopened, a known,
     minor gap, not something this pass fixes. */
  var UPDATABLE_FIELDS = ['name', 'text', 'url', 'color', 'tags', 'properties', 'x', 'y', 'w', 'h', 'pinned'];

  function updateCardData(id, patch) {
    var card = cards[id];
    if (!card) {
      console.error('[Kanvaz] updateCardData("' + id + '"), no card with that id, nothing changed');
      return null;
    }
    if (!patch || typeof patch !== 'object') {
      console.error('[Kanvaz] updateCardData("' + id + '") requires a patch object');
      return null;
    }

    var changed = false;
    var ignored = [];
    for (var k in patch) {
      if (Object.prototype.hasOwnProperty.call(patch, k) && UPDATABLE_FIELDS.indexOf(k) === -1) ignored.push(k);
    }
    if (ignored.length) {
      console.warn('[Kanvaz] updateCardData("' + id + '"), ignoring field(s) not in UPDATABLE_FIELDS: ' + ignored.join(', '));
    }

    for (var i = 0; i < UPDATABLE_FIELDS.length; i++) {
      var f = UPDATABLE_FIELDS[i];
      if (Object.prototype.hasOwnProperty.call(patch, f)) {
        card[f] = patch[f];
        changed = true;
      }
    }
    if (!changed) return card;
    /* New plain words replace any formatting, so the rich copy is rebuilt from them when the card is drawn again. */
    if (Object.prototype.hasOwnProperty.call(patch, 'text') && (card.type === 'note' || card.type === 'text')) card.rich = null;

    /* w/h go through the same floor every other resize path enforces —
       a caller-supplied patch is exactly the kind of unchecked input
       createPluginCard() already has a near-identical guard for. */
    if (patch.w !== undefined) {
      var w = Number(card.w);
      card.w = (isFinite(w) && w > 0) ? Math.max(CARD_MIN_W, w) : CARD_MIN_W;
    }
    if (patch.h !== undefined) {
      var h = Number(card.h);
      card.h = (isFinite(h) && h > 0) ? Math.max(CARD_MIN_H, h) : CARD_MIN_H;
    }

    var wasSelected = (selectedId === id);
    var el = document.getElementById(id);
    /* Audit fix: same removeChild+renderCard rebuild as above leaked a
       3D card's live Three.js viewer (renderer/GPU context/geometries/
       textures/ResizeObserver/rAF loop) every time — buildModel3DCard()
       unconditionally overwrites model3dInstances[id] with a fresh
       instance, so the OLD one's dispose() was never called and just
       got dropped. Reachable via something as ordinary as renaming a 3D
       card (startRenameCard -> updateCardData), not just MCP/plugins —
       a few renames exhausts Chromium's ~16 WebGL-context limit. Same
       leak existed for a PDF file-ref card's pdf.js document. Both are
       already the exact functions rebuildCardMedia() calls for the same
       reason on its own rebuild path — mirrored here. */
    disposeModel3D(id);
    disposePdfPreview(id);
    if (el && el.parentNode) el.parentNode.removeChild(el);
    /* Audit fix: this removes+recreates the card's whole DOM element
       (needed since the patch can change type-dependent structure), but
       never told KanvazAnnotate — its overlays{} map kept pointing at
       the just-removed canvas, and attach()'s own `if (overlays[cardId])
       return` guard then blocked ever creating a fresh one. Reachable
       only via MCP Bridge's updateCard tool or a plugin (the UI's own
       card-editing paths don't route through here), but the result was
       a card's annotations silently going invisible until a full board
       reload — the strokes survive in card.annotations so nothing is
       actually lost, just unreachable on screen. Detach before removal,
       reattach after render so the overlay follows the new element. */
    if (typeof KanvazAnnotate !== 'undefined') KanvazAnnotate.detach(id);
    renderCard(card);
    if (card.annotations && card.annotations.length && typeof KanvazAnnotate !== 'undefined') {
      var newEl = document.getElementById(id);
      if (newEl) KanvazAnnotate.loadStrokes(id, card.annotations, newEl);
    }
    if (card.pinned) {
      var newEl = document.getElementById(id);
      if (newEl) newEl.classList.add('pinned');
    }
    if (wasSelected) selectCard(id);

    KanvazApp.markDirty();
    if (typeof KanvazHistory !== 'undefined') KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
    return card;
  }

  /* setTagsCore() does the actual mutation with no dirty/history/event
     side effects, so a batch caller (setTagsMultiple() below) can apply
     it to many cards behind one history push instead of one per card.
     Sole real caller of the UI-facing setTags() below is properties.js's
     Tags section (v8.9.0 — tag editing moved out of an in-card tag bar
     into the Properties panel only), which re-renders itself directly
     after every call, so no DOM refresh happens here anymore either. */
  function setTagsCore(id, tags) {
    var card = cards[id];
    if (!card) {
      console.error('[Kanvaz] setTags("' + id + '"), no card with that id, nothing changed');
      return null;
    }
    /* Bug-bounty fix (v5.3.0): used to noteRecentTag() every tag in the
       new list, including ones the card already had — a bulk-tag over
       Map View's selection (setTagsMultiple, below) would re-surface
       every pre-existing tag on every selected card as "recently used",
       flooding the 8-slot recency list with old tags and burying the one
       tag the user actually just typed. Only the genuinely NEW tags
       (present now, absent from the card's previous list) count as a
       real "use" for recency purposes. */
    var prevTags = card.tags || [];
    card.tags = Array.isArray(tags) ? tags.slice() : [];
    for (var ti = 0; ti < card.tags.length; ti++) {
      if (prevTags.indexOf(card.tags[ti]) === -1) noteRecentTag(card.tags[ti]);
    }
    return card;
  }

  function setTags(id, tags) {
    var card = setTagsCore(id, tags);
    if (!card) return null;
    KanvazApp.markDirty();
    if (typeof KanvazHistory !== 'undefined') KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
    return card;
  }

  /* v5.2.0 — fixes the known bulk-tag-undo-batching gap (flagged since
     v4.7.0): Map View's bulk "Tag" action used to call setTags() once per
     selected card, pushing one undo step per card instead of one for the
     whole batch — still fully undoable, just needed more than one Ctrl+Z
     for a large selection. ids: array of card ids. tagOf(id): function
     returning the full new tag array for that card (the caller already
     knows how to add/remove a tag from each card's existing list). */
  function setTagsMultiple(ids, tagOf) {
    if (!ids || !ids.length) return;
    var changedAny = false;
    for (var i = 0; i < ids.length; i++) {
      var newTags = tagOf(ids[i]);
      if (newTags && setTagsCore(ids[i], newTags)) changedAny = true;
    }
    if (changedAny) {
      KanvazApp.markDirty();
      if (typeof KanvazHistory !== 'undefined') KanvazHistory.push();
      for (var j = 0; j < ids.length; j++) {
        var c = cards[ids[j]];
        if (c) emitCardEvent('cardUpdate', c);
      }
    }
  }

  /* Pure, read-only — mirrors app.js's applySearchFilter() matching
     logic (name/type/tag substring, case-insensitive) but RETURNS
     matches instead of dimming DOM elements, since a programmatic
     caller (or a future in-app search-that-returns-results feature)
     needs data back, not a visual side effect. Deliberately not shared
     code with applySearchFilter() — that one is tightly coupled to
     el.style.opacity DOM mutation, this one has zero DOM dependency. */
  function search(query) {
    var q = (query || '').trim().toLowerCase();
    if (!q) return [];
    var out = [];
    for (var id in cards) {
      var c = cards[id];
      var nameMatch = (c.name || '').toLowerCase().indexOf(q) !== -1;
      var typeMatch = (c.type || '').toLowerCase().indexOf(q) !== -1;
      var tagMatch = false;
      if (c.tags && c.tags.length) {
        for (var t = 0; t < c.tags.length; t++) {
          if (c.tags[t].toLowerCase().indexOf(q) !== -1) { tagMatch = true; break; }
        }
      }
      if (nameMatch || typeMatch || tagMatch) out.push(c);
    }
    return out;
  }

  /* ── Duplicate ── */

  /* Clones one card and inserts the copy — no selection change, no
     history push, no dirty flag. Shared by the single and bulk paths,
     same split as removeCardCore/finishDelete above. */
  function duplicateCardCore(id) {
    var src = cards[id];
    if (!src) return null;

    var newCard;
    try {
      newCard = JSON.parse(JSON.stringify(src));
    } catch (e) {
      /* Audit fix: pluginData is arbitrary, plugin-controlled data with
         no guarantee of being JSON-safe (circular reference, a
         function, etc.). An uncaught clone failure here used to abort
         duplicateCardCore() entirely, and duplicateSelected()'s batch
         loop has no per-item try/catch, so one bad plugin card inside a
         multi-select duplicate silently aborted the WHOLE batch partway
         through, with nothing added and no error shown for that or any
         later card in the selection. Fall back to a shallow copy with
         pluginData dropped rather than hard-failing the batch. */
      console.error('[Kanvaz] duplicate: card "' + id + '" could not be deep-cloned (likely non-JSON-safe pluginData), duplicating without it:', e.message);
      newCard = {};
      for (var k in src) {
        if (Object.prototype.hasOwnProperty.call(src, k)) newCard[k] = src[k];
      }
      newCard.pluginData = null;
    }
    newCard.id  = nextId();
    newCard.x  += 20;
    newCard.y  += 20;
    newCard.z   = ++zCounter;
    /* v6.4.0 — Duplicate always forks to an independent copy, even for a
       shared card. Keeping the same sharedId here would silently turn
       "Duplicate" into "add another linked instance to this same board"
       — a very different, much more surprising action than what
       Duplicate does for every other field, and one that already has
       its own explicit entry point ("Share to board"). */
    newCard.sharedId = null;

    cards[newCard.id] = newCard;
    renderCard(newCard);
    emitCardEvent('cardCreate', newCard);
    return newCard.id;
  }

  function duplicateCard(id) {
    var newId = duplicateCardCore(id);
    if (!newId) return;
    selectCard(newId);
    updateCount();
    KanvazApp.markDirty();
    KanvazHistory.push();
    KanvazUI.toast('Duplicated');
  }

  /* ── Create a card from a full serialised record (v6.5.0) ──
     Generic escape hatch: takes ANY card-shaped object matching what
     serialise()/deserialise() already round-trip (the exact shape a
     template file or a KanvazPluginAPI.getCards() clone already is) and
     inserts it into the LIVE board as one new card, without touching or
     clearing anything else already on the board — unlike deserialise(),
     which replaces the whole board's cards[] wholesale. This is what
     lets a plugin (the Template Maker & Manager official plugin, first)
     insert an arbitrary card type from a saved template, instead of
     being limited to registerCardType()'s own create() (which only ever
     makes ONE specific plugin-owned type, not "any card"). Always forks
     to a fresh, independent card — an imported/inserted card is never
     silently made a shared-card instance of whatever it happened to be
     shared with in its original file. */
  function createCardFromSerialized(data, x, y) {
    if (!data || typeof data.type !== 'string') return null;
    var c = {};
    for (var k in data) {
      if (Object.prototype.hasOwnProperty.call(data, k)) c[k] = data[k];
    }
    c.id = nextId();
    c.sharedId = null;
    if (typeof x === 'number') c.x = x;
    if (typeof y === 'number') c.y = y;
    c.z = ++zCounter;
    if (!c.tags) c.tags = [];
    if (!c.properties) c.properties = {};
    if (!c.annotations) c.annotations = [];
    if (c.opacity === undefined) c.opacity = 1.0;
    if (c.pinned === undefined) c.pinned = false;

    cards[c.id] = c;
    try {
      renderCard(c);
    } catch (e) {
      console.error('[Kanvaz] createCardFromSerialized: card "' + c.id + '" (type "' + c.type + '") failed to render, removing it:', e.message);
      delete cards[c.id];
      return null;
    }
    updateEmptyState();
    updateCount();
    if (typeof KanvazHistory !== 'undefined') KanvazHistory.push();
    emitCardEvent('cardCreate', c);
    return c.id;
  }

  /* Multi-select aware duplicate: one card behaves exactly as before;
     more than one duplicates the whole set behind one history push and
     selects the new copies (mirrors what a single Ctrl+D does — the
     result of the action becomes the new selection). */
  /* ── Copy and paste cards (Ctrl+C, Ctrl+V) ──
     Copy keeps a deep copy of the selected cards, in memory, and puts a marker on the system clipboard.
     Paste only brings the cards back when the clipboard still holds that marker, so copying something else
     afterwards (a picture from a browser, text) pastes that instead. Pasted cards are independent copies,
     never shared-card instances, and arrive a little offset from the originals so they are easy to spot.
     Works across boards, because the copy lives in memory rather than on a board. */
  var cardClipboard = null;
  var CARD_CLIP_MARKER = 'kanvaz-cards:';
  var cardClipSerial = 0;
  var cardClipMarker = '';

  function copySelected() {
    var ids = getSelectedIds();
    if (!ids.length) return null;
    var copies = [];
    for (var i = 0; i < ids.length; i++) {
      var src = cards[ids[i]];
      if (!src) continue;
      var c;
      try { c = JSON.parse(JSON.stringify(src)); }
      catch (e) { c = {}; for (var k in src) { if (Object.prototype.hasOwnProperty.call(src, k)) c[k] = src[k]; } c.pluginData = null; }
      copies.push(c);
    }
    if (!copies.length) return null;
    cardClipSerial++;
    cardClipMarker = CARD_CLIP_MARKER + Date.now().toString(36) + '-' + cardClipSerial;
    cardClipboard = { cards: copies, pastes: 0, marker: cardClipMarker };
    return cardClipMarker;
  }

  /* true if the pasted marker is ours, so the caller knows to skip the picture paste */
  function isCardClipboardMarker(text) {
    return !!(cardClipboard && typeof text === 'string' && text === cardClipboard.marker);
  }

  function pasteCards() {
    if (!cardClipboard || !cardClipboard.cards.length) return 0;
    cardClipboard.pastes++;
    var step = 24 * cardClipboard.pastes;
    var newIds = [];
    for (var i = 0; i < cardClipboard.cards.length; i++) {
      var d = JSON.parse(JSON.stringify(cardClipboard.cards[i]));
      var nid = createCardFromSerialized(d, (d.x || 0) + step, (d.y || 0) + step);
      if (nid) newIds.push(nid);
    }
    if (!newIds.length) return 0;
    if (newIds.length === 1) selectCard(newIds[0]); else setMultiSelection(newIds);
    updateCount();
    KanvazApp.markDirty();
    KanvazHistory.push();
    KanvazUI.toast(newIds.length === 1 ? 'Pasted' : 'Pasted ' + newIds.length + ' cards');
    return newIds.length;
  }

  function duplicateSelected() {
    var ids = getSelectedIds();
    if (!ids.length) return;
    if (ids.length === 1) { duplicateCard(ids[0]); return; }

    var newIds = [];
    for (var i = 0; i < ids.length; i++) {
      var nid = duplicateCardCore(ids[i]);
      if (nid) newIds.push(nid);
    }
    if (!newIds.length) return;

    setMultiSelection(newIds);
    updateCount();
    KanvazApp.markDirty();
    KanvazHistory.push();
    KanvazUI.toast('Duplicated ' + newIds.length + ' cards');
  }

  /* ── Shared cards across boards (v6.4.0) ──
     "Share to board" turns THIS card into a shared card (assigning it a
     sharedId the first time, if it doesn't have one yet) and drops a new
     linked instance onto a different board — content stays in sync
     because both instances round-trip through KanvazBoards' registry on
     every save/load (see serialise()/deserialise() above). "Unlink" is
     the reverse: this one instance keeps its current content as its own
     private copy and stops listening to the shared registry. */
  function shareCardToBoard(id, targetBoardId) {
    var card = cards[id];
    if (!card) return { ok: false, error: 'card not found' };
    if (typeof KanvazBoards === 'undefined' || !KanvazBoards.newSharedId) {
      return { ok: false, error: 'boards module unavailable' };
    }

    /* Audit fix: card.sharedId used to be assigned and the registry
       written UNCONDITIONALLY, before knowing whether
       addSharedInstanceToBoard() would actually succeed (it refuses an
       unknown target board id, or the currently-active board). A failed
       call left the card with a sharedId set and a live registry entry
       for it, but zero board instances actually pointing at it anywhere
      , an orphaned "shared" card that isn't shared with anything, and
       whose badge never synced (syncSharedBadge only runs on success)
       so the inconsistency wasn't even visible. Track whether sharedId
       was newly assigned here so a failure can roll it — and the
       registry write — back to exactly the pre-call state. */
    var isNewSharedId = !card.sharedId;
    var sharedId = card.sharedId || KanvazBoards.newSharedId();

    /* Push current content into the registry right away (rather than
       waiting for the next save/switch) so the target board — which may
       become active before this one saves again — sees it immediately.
       buildFullCardRecord() is the same normalizer serialise() itself
       uses, so this can't drift from what an actual save would produce. */
    var full = buildFullCardRecord(card);
    full.sharedId = sharedId;
    var content = {};
    for (var ck in full) {
      if (SHARED_CARD_INSTANCE_FIELDS.indexOf(ck) === -1) content[ck] = full[ck];
    }
    KanvazBoards.setSharedCardContent(sharedId, content);

    var stub = { sharedId: sharedId, id: nextId(), x: card.x, y: card.y, w: card.w, h: card.h, z: card.z, pinned: false, opacity: 1.0, mapPosition: null };
    var result = KanvazBoards.addSharedInstanceToBoard(targetBoardId, stub);
    if (result.ok) {
      card.sharedId = sharedId;
      syncSharedBadge(card);
      KanvazApp.markDirty();
    } else if (isNewSharedId && typeof KanvazBoards.deleteSharedCardContent === 'function') {
      KanvazBoards.deleteSharedCardContent(sharedId);
    }
    return result;
  }

  /* Audit fix: used to return nothing at all — a bad id or a card that
     was never shared silently did nothing, indistinguishable from a real
     unlink to any caller. The MCP Bridge plugin's own unlinkSharedCard
     tool wrapped this and always reported {ok:true} regardless, since it
     had no signal to check. Returns a real boolean now so callers (and
     that plugin) can tell a no-op from an actual unlink. */
  function unlinkSharedCard(id) {
    var card = cards[id];
    if (!card || !card.sharedId) return false;
    card.sharedId = null;
    syncSharedBadge(card);
    KanvazApp.markDirty();
    KanvazHistory.push();
    KanvazUI.toast('Unlinked, this is now its own independent copy');
    return true;
  }

  /* Adds/removes the "shared" badge on an already-rendered card in place
     — deliberately NOT a full renderCard() re-run, which would append a
     second DOM element with the same id rather than replacing the first
     (renderCard() is only ever called for a card that doesn't have an
     element yet: initial deserialise, create, duplicate). */
  function syncSharedBadge(card) {
    var el = document.getElementById(card.id);
    if (!el) return;
    var titleRow = el.querySelector('.card-bar-title-row');
    if (!titleRow) return;
    var existing = titleRow.querySelector('.card-bar-shared-icon');
    if (card.sharedId) {
      if (!existing) {
        var b = document.createElement('span');
        b.className = 'card-bar-shared-icon';
        b.title = 'Shared across boards, editing it here updates every board it appears on';
        b.textContent = '⛓';
        titleRow.insertBefore(b, titleRow.firstChild);
      }
    } else if (existing) {
      existing.parentNode.removeChild(existing);
    }
  }

  /* ── Pin ── */

  function togglePin(id) {
    var card = cards[id];
    if (!card) return;
    card.pinned = !card.pinned;
    var el = document.getElementById(id);
    if (el) {
      if (card.pinned) {
        el.classList.add('pinned');
      } else {
        el.classList.remove('pinned');
      }
    }
    KanvazUI.toast(card.pinned ? 'Card pinned' : 'Card unpinned');
    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
  }

  /* Multi-select aware pin toggle: one card behaves exactly as before
     (including its own toast); more than one toggles every selected
     card to the SAME target state (based on the primary/last-selected
     card's current state) behind one toast and one history push,
     rather than N individual "Card pinned"/"Card unpinned" toasts that
     could each disagree if cards started in a mixed pinned state. */
  function togglePinSelected() {
    var ids = getSelectedIds();
    if (!ids.length) return;
    if (ids.length === 1) { togglePin(ids[0]); return; }

    var primary = cards[selectedId];
    var target = primary ? !primary.pinned : true;
    var changed = 0;

    for (var i = 0; i < ids.length; i++) {
      var card = cards[ids[i]];
      if (!card || card.pinned === target) continue;
      card.pinned = target;
      var el = document.getElementById(ids[i]);
      if (el) el.classList[target ? 'add' : 'remove']('pinned');
      changed++;
      emitCardEvent('cardUpdate', card);
    }

    if (!changed) return;
    KanvazUI.toast((target ? 'Pinned ' : 'Unpinned ') + changed + ' cards');
    KanvazApp.markDirty();
    KanvazHistory.push();
  }

  /* ── Helpers ── */

  function updateEmptyState() {
    var hasCards = Object.keys(cards).length > 0;
    KanvazApp.updateEmptyState(!hasCards);
  }

  function updateCount() {
    var n = Object.keys(cards).length;
    KanvazApp.updateCardCount(n);
  }

  /* ── Serialise / deserialise ── */

  /* Fields that stay per-instance even for a shared card — everything
     about WHERE/HOW it sits on THIS particular board, never what it
     actually is. Kept as an explicit list (not "everything else") so a
     future card field defaults to being SHARED (round-tripped through
     the registry, so every board sees the same content) unless someone
     deliberately decides it's per-placement and adds it here. */
  var SHARED_CARD_INSTANCE_FIELDS = ['id', 'sharedId', 'x', 'y', 'w', 'h', 'z', 'pinned', 'opacity', 'mapPosition'];

  /* Builds the full, unsplit record for a live card — every persisted
     field, shared-card content included. Used by BOTH serialise() (which
     then splits a shared card's record into registry-content + stub) and
     serialiseForHistory() (which needs the complete record every time,
     never a stub, see that function's own comment for why). Pulled out
     so the two callers can't drift on which fields exist or what their
     defaults are. */
  function buildFullCardRecord(c) {
    var strokes = (typeof KanvazAnnotate !== 'undefined')
      ? KanvazAnnotate.getStrokes(c.id)
      : (c.annotations || []);
    return {
      id:          c.id,
      type:        c.type,
      dataUrl:     c.dataUrl,
      name:        c.name,
      path:        c.path,
      x:           c.x,
      y:           c.y,
      w:           c.w,
      h:           c.h,
      z:           c.z,
      pinned:      c.pinned,
      text:        c.text || '',
      opacity:     c.opacity !== undefined ? c.opacity : 1.0,
      flipH:       c.flipH  || false,
      flipV:       c.flipV  || false,
      naturalW:    c.naturalW || c.w,
      naturalH:    c.naturalH || c.h,
      annotations: strokes,
      /* v3 fields */
      tags:        c.tags        || [],
      properties:  c.properties  || {},
      mapPosition: c.mapPosition || null,
      url:         c.url         || null,
      urlPreview:  c.urlPreview  || null,
      color:       c.color       || null,
      palette:     c.palette     || null,
      mimeType:    c.mimeType    || null,
      /* v4.2.0 — plugin-owned card types read/write this bucket
         directly (render(el, card) has the whole card object); a
         plugin's create()/render() are responsible for its shape,
         Kanvaz core just round-trips it opaquely. */
      pluginData:  c.pluginData  || null,
      /* v4 fields — per-card display/playback preferences. Each of
         these already has a "missing → default" fallback wherever
         it's read (objectFit in buildImageCard, playbackRate in
         buildVideoCard, audioLoop in buildAudioCard, colorFormat in
         buildColorCard), so omitting them here is silently "safe"
         but throws the feature away on every save — this whitelist
         has to be kept in sync by hand whenever a new persisted
         per-card field is added. */
      objectFit:    c.objectFit    || null,
      /* Issue 26 — non-destructive crop, fractions of the picture's natural
         size ({x,y,w,h}). Content, not instance: a shared card is cropped on
         every board it appears on. */
      crop:         c.crop         || null,
      playbackRate: c.playbackRate || null,
      audioLoop:    c.audioLoop    || false,
      colorFormat:  c.colorFormat  || null,
      muted:        c.muted        !== undefined ? c.muted : null,
      /* v7.x — real per-card volume level (0–1), not just binary mute. */
      volume:       c.volume       !== undefined ? c.volume : null,
      /* v7.x — PDF preview's current page/zoom (file-ref cards pointing
         at a .pdf), same "missing → sensible default" fallback pattern
         as the rest of this per-card-display-preference block. */
      pdfPage:      c.pdfPage      || null,
      pdfZoom:      c.pdfZoom      || null,
      /* v7.x — 3D model preview display preferences (embedded model
         card, dataUrl holds the actual .glb/.gltf/.obj/.fbx bytes like
         any other media type). */
      modelFormat:      c.modelFormat      || null,
      renderMode:       c.renderMode       || null,
      lighting:         (c.lighting === 'soft' || c.lighting === 'flat') ? c.lighting : null,
      upAxis:           c.upAxis           || null,
      bgColor:          c.bgColor          || null,
      animationPlaying: c.animationPlaying || false,
      animationClip:    (typeof c.animationClip === 'number') ? c.animationClip : 0,
      /* v8.x — camera orbit position, now persisted (was deliberately
         NOT saved through v7.4.0-v8.2.0: "every load resets to a framed
         default view"). Revisited once 3D became this line's flagship
         identity rather than a launch-scope footnote. Plain {x,y,z}
         objects (not THREE.Vector3 instances) so this round-trips
         through JSON like every other card field. */
      cameraPosition:   c.cameraPosition   || null,
      cameraTarget:     c.cameraTarget     || null,
      /* v7.x — non-destructive image/video adjustments (setAdjustment,
         applied as a CSS filter, never touching dataUrl). Same
         "missing -> default" fallback as objectFit etc. above. */
      adjustBrightness: c.adjustBrightness !== undefined ? c.adjustBrightness : null,
      adjustContrast:   c.adjustContrast   !== undefined ? c.adjustContrast   : null,
      adjustSaturate:   c.adjustSaturate   !== undefined ? c.adjustSaturate   : null,
      /* v7.x — persistent card grouping (Ctrl+G/Ctrl+Shift+G). */
      groupId:      c.groupId      || null,
      /* v7.x — Layers panel visibility toggle (distinct from Isolate
         View's transient hide, which never touches this field). */
      hidden:       c.hidden       || false,
      /* v8.9 — Layers panel "highlight" star, direct request: "since
         locking is diff [from] pinning", the existing `pinned` field
         is already labeled "Pin" throughout the app's UI (right-click
         menu, P shortcut, Shortcuts overlay) but actually means LOCK
         (comment on the lockBtn icon in renderLayersInto explains why).
         A second, unrelated "pin" meaning in the same panel would be
         genuinely confusing, so this is named `highlighted` and shown
         as a star, not another "pin": a purely visual "make this one
         easy to spot in a long list" marker, no locking/visibility
         side effects of its own. */
      highlighted:  c.highlighted  || false,
      /* v6.4.0 */
      sharedId:     c.sharedId     || null,
      /* 9.2.0 — per-card preview-quality override (Properties). Bug caught
         before shipping any further: this field was written by
         properties.js and read live by cards.js/main.js, but never added
         here — every override would have been silently dropped on the
         very next save/reload, since this function is the actual
         whitelist of what persists (dataUrl and everything else above
         only survives because it's listed; nothing here is automatic). */
      previewQuality: c.previewQuality || null,
      stack:        (c.stack === 'front' || c.stack === 'back') ? c.stack : null,
      /* 9.9.2: rich text as cleaned HTML. null means plain. */
      rich: (typeof c.rich === 'string' && c.rich) ? c.rich : null,
      /* 9.9.2: rotation in degrees. Missing means 0. */
      rot: (typeof c.rot === 'number' && isFinite(c.rot) && c.rot) ? normAngle(c.rot) : 0,
      /* 9.2.0 — an .obj's companion .mtl, embedded as plain text at import
         time (see main.js's findCompanionMtl) so the card stays
         self-contained like every other embedded model, no live file
         access needed to re-render it later. */
      mtlText: c.mtlText || null,
      /* 9.5.2 — text card font-size/color, direct request ("i cant
         resize the text add property for resizing text in the text
         card... add text color asw"). null means "use the default"
         (buildTextCard's own fallback), same missing->default pattern
         as objectFit/colorFormat above — an existing text card with
         neither field keeps rendering exactly as before. */
      fontSize:  c.fontSize  || null,
      textColor: c.textColor || null,
      frame:     !!c.frame,
      /* 9.5.2 — Map View per-node note, direct request ("like a comment
         reply... don't show it always"). Independent of a connection's
         own `note` field (connections.js) — this belongs to the NODE
         itself, not to any one relationship it's part of. */
      mapNote: c.mapNote || null
    };
  }

  function serialise() {
    var out = [];
    for (var id in cards) {
      var c = cards[id];
      var full = buildFullCardRecord(c);

      /* v6.4.0 — shared cards: split into a content payload (pushed into
         KanvazBoards' cross-board registry) and a lightweight per-board
         stub (what actually gets stored in THIS board's cards[]). See
         boards.js's sharedCards block comment for the full design. */
      if (c.sharedId && typeof KanvazBoards !== 'undefined' && KanvazBoards.setSharedCardContent) {
        var content = {};
        for (var k in full) {
          if (SHARED_CARD_INSTANCE_FIELDS.indexOf(k) === -1) content[k] = full[k];
        }
        KanvazBoards.setSharedCardContent(c.sharedId, content);

        var stub = { sharedId: c.sharedId };
        for (var si = 0; si < SHARED_CARD_INSTANCE_FIELDS.length; si++) {
          var f = SHARED_CARD_INSTANCE_FIELDS[si];
          stub[f] = full[f];
        }
        out.push(stub);
      } else {
        out.push(full);
      }
    }
    return out;
  }

  /* v6.4.0 — used by history.js for undo/redo snapshots ONLY, never for
     the save file. Undo needs the complete live state of every card
     exactly as it was at that point in time, including a shared card's
     full content, serialise()'s stub/registry split is wrong here: the
     registry is a single mutable object with no undo history of its
     own, so restoring an old STUB against the CURRENT registry content
     would silently "un-revert" any shared-card edit undo is trying to
     roll back. No registry writes happen here either — snapshotting
     board state for undo must never have the side effect of overwriting
     other boards' view of a shared card. */
  function serialiseForHistory() {
    var out = [];
    for (var id in cards) {
      out.push(buildFullCardRecord(cards[id]));
    }
    return out;
  }

  function deserialise(arr) {
    clearAll();
    if (!arr) return;
    for (var i = 0; i < arr.length; i++) {
      var c = arr[i];

      /* v6.4.0 — shared cards. Two different shapes can arrive here with
         a sharedId set:
         (a) a save-file STUB — {sharedId, x, y, w, h, z, pinned, opacity,
             mapPosition} only, no `type` — needs its real content merged
             back in from KanvazBoards' registry, every time, so an edit
             made on a different board while this one wasn't active is
             picked up the moment this board becomes active again.
         (b) a FULL record with content already present — from
             KanvazHistory's undo/redo (serialiseForHistory() always
             returns full records, see its own comment for why). An
             undo/redo that reverts a shared card's content IS an edit , 
             like any other edit to a shared card, it must be pushed back
             into the registry so other boards see the reverted content
             too, not silently ignored in favor of whatever's currently
             sitting in the registry. */
      if (c.sharedId) {
        if (c.type !== undefined) {
          if (typeof KanvazBoards !== 'undefined' && KanvazBoards.setSharedCardContent) {
            var restoredContent = {};
            for (var rk in c) {
              if (SHARED_CARD_INSTANCE_FIELDS.indexOf(rk) === -1) restoredContent[rk] = c[rk];
            }
            KanvazBoards.setSharedCardContent(c.sharedId, restoredContent);
          }
        } else {
          var sharedContent = (typeof KanvazBoards !== 'undefined' && KanvazBoards.getSharedCardContent)
            ? KanvazBoards.getSharedCardContent(c.sharedId)
            : null;
          if (sharedContent) {
            var merged = {};
            for (var ck in sharedContent) merged[ck] = sharedContent[ck];
            for (var fi = 0; fi < SHARED_CARD_INSTANCE_FIELDS.length; fi++) {
              var ff = SHARED_CARD_INSTANCE_FIELDS[fi];
              merged[ff] = c[ff];
            }
            merged.sharedId = c.sharedId;
            c = merged;
          } else {
            c.type = c.type || 'unknown';
          }
        }
      }

      /* Audit fix: this loop used to have no per-card isolation —
         `cards[c.id] = c` ran, then renderCard(c) ran, with nothing
         catching a throw from either. Since buildPluginCard() already
         has its own try/catch (a plugin render() failure degrades to
         buildUnknownCard and can't escape here), this is now a second,
         outer safety net for anything else that could throw in this
         loop body — without it, ANY uncaught exception partway through
         would silently truncate the board: every card at or after the
         failure point would never be added to cards{} at all, and a
         save right after would write a silently-shortened file. Wrap
         each card's full restore in try/catch so one bad entry is
         skipped (with a console error) instead of taking the rest of
         the board down with it. */
      try {
        /* A .kanvaz file may come from anyone. Embedded media must be a data:
           URL and a URL-preview image must be a data:image/ URL: anything
           else (file://host/share/x.png, http://...) would make the renderer
           reach out on load. objectFit is written into a style string, so it
           is limited to the real CSS keywords. */
        if (c.dataUrl != null && !(typeof c.dataUrl === 'string' && /^data:/i.test(c.dataUrl))) c.dataUrl = null;
        if (c.urlPreview && typeof c.urlPreview === 'object' && c.urlPreview.image != null &&
            !(typeof c.urlPreview.image === 'string' && /^data:image\//i.test(c.urlPreview.image))) {
          c.urlPreview.image = null;
        }
        if (c.objectFit != null && ['cover', 'contain', 'fill', 'none', 'scale-down'].indexOf(c.objectFit) === -1) c.objectFit = null;
        /* crop is written into a style string too, so it is validated as four
           finite fractions inside the picture or dropped, never repaired. */
        c.crop = (c.crop != null && typeof KanvazCropUtils !== 'undefined') ? KanvazCropUtils.sanitize(c.crop) : null;

        /* v3 field defaults — ensures v2.x files load cleanly */
        if (!c.tags)        c.tags        = [];
        if (!c.properties)  c.properties  = {};
        if (!c.mapPosition) c.mapPosition = null;
        if (!c.url)         c.url         = null;
        if (!c.urlPreview)  c.urlPreview  = null;
        if (!c.color)       c.color       = null;
        if (!c.palette)     c.palette     = null;
        if (!c.mimeType)    c.mimeType    = null;
        if (!c.pluginData)  c.pluginData  = null;

        /* v4 field defaults — ensures pre-4.0 files (and files saved by
           the buggy 4.0.0 serialise() that dropped these) load cleanly.
           Render-time code also falls back per-field, this just keeps
           the in-memory card object's shape consistent right after load. */
        if (!c.objectFit)    c.objectFit    = null;
        if (!c.playbackRate) c.playbackRate = null;
        if (!c.audioLoop)    c.audioLoop    = false;
        if (!c.colorFormat)  c.colorFormat  = null;
        if (c.muted === undefined) c.muted  = null;
        if (c.volume === undefined) c.volume = null;
        if (!c.pdfPage) c.pdfPage = null;
        if (!c.pdfZoom) c.pdfZoom = null;
        if (!c.modelFormat) c.modelFormat = null;
        if (!c.renderMode)  c.renderMode  = 'normal';
        if (!c.bgColor)     c.bgColor     = null;
        if (c.animationPlaying === undefined) c.animationPlaying = false;
        if (typeof c.animationClip !== 'number') c.animationClip = 0;
        if (!c.cameraPosition) c.cameraPosition = null;
        if (!c.cameraTarget)   c.cameraTarget   = null;
        if (c.sharedId === undefined) c.sharedId = null;
        if (typeof c.rot !== 'number' || !isFinite(c.rot)) c.rot = 0;
        if (typeof c.rich !== 'string') c.rich = null;
        else if (typeof KanvazRichText !== 'undefined') c.rich = KanvazRichText.sanitize(c.rich);
        if (!c.fontSize)  c.fontSize  = null;
        if (c.stack !== 'front' && c.stack !== 'back') delete c.stack;
        if (!c.textColor) c.textColor = null;
        if (!c.frame) c.frame = false;
        if (!c.mapNote)   c.mapNote   = null;

        cards[c.id] = c;
        renderCard(c);
        if (c.z > zCounter) zCounter = c.z;

        /* Restore opacity */
        if (c.opacity !== undefined && c.opacity !== 1.0) {
          var el = document.getElementById(c.id);
          if (el) el.style.opacity = c.opacity;
        }

        /* Restore annotations — BEFORE flip, so the annotation canvas
           (created by loadStrokes -> attach) already exists by the time
           flip-restore below looks for it. */
        if (c.annotations && c.annotations.length && typeof KanvazAnnotate !== 'undefined') {
          var cardEl = document.getElementById(c.id);
          if (cardEl) KanvazAnnotate.loadStrokes(c.id, c.annotations, cardEl);
        }

        /* Restore flip — also applies to the annotation overlay (audit
           fix: on load, only the media element was ever flipped; the
           overlay stayed unmirrored until the user manually re-flipped
           the card in that session). */
        if (c.flipH || c.flipV) {
          var fel = document.getElementById(c.id);
          if (fel) {
            var sx = c.flipH ? -1 : 1;
            var sy = c.flipV ? -1 : 1;
            var media = fel.querySelector('img, video');
            if (media) media.style.transform = 'scale(' + sx + ',' + sy + ')';
            var annotCanvas = fel.querySelector('.annotation-canvas');
            if (annotCanvas) annotCanvas.style.transform = 'scale(' + sx + ',' + sy + ')';
          }
        }
      } catch (e) {
        console.error('[Kanvaz] failed to load card' + (c && c.id ? ' "' + c.id + '"' : '') + ', skipping it, the rest of the board will still load:', e.message);
      }
    }
    updateEmptyState();
    updateCount();
  }

  function clearAll() {
    if (typeof KanvazAnnotate !== 'undefined') KanvazAnnotate.detachAll();
    for (var id in cards) {
      var el = document.getElementById(id);
      if (el) {
        /* Audit fix: unlike removeCardCore (single-card delete), this
           path never paused video/audio before detaching it — and this
           is the path board switch, file open, AND every undo/redo
           runs through. A detached-but-still-playing <video>/<audio>
           keeps decoding (uncollectable) and, if unmuted, keeps
           playing audibly from a card that's no longer on screen.
           Clearing src + calling load() after pause fully releases the
           decoder instead of leaving it in limbo. */
        var mediaEl = el.querySelector('video, audio');
        if (mediaEl) {
          mediaEl.pause();
          mediaEl.removeAttribute('src');
          mediaEl.load();
        }
        disposeModel3D(id);
        disposePdfPreview(id);
        el.parentNode.removeChild(el);
      }
    }
    cards = {};
    selectedId = null;
    multiSelectedIds = [];
    updateEmptyState();
    updateCount();
  }

  function getAll() {
    return cards;
  }

  /* Real board thumbnails (replacing the Home Screen's gradient-banner
     placeholder) — a small offscreen canvas with one colored rectangle
     per card, same type-color scheme and "fit everything, 30% padding"
     framing as ui.js's own minimap (drawMinimap/computeWorld), kept as
     an independent copy rather than a shared dependency since a
     thumbnail is generated once at save time (boards.js's
     writeSerialisedBoardTo) and has no live viewport indicator or
     click-to-pan behavior to share with the minimap's own render loop.
     JPEG at modest quality, not PNG — this can run on every save, and
     a lossless PNG of even a simple rectangle collage is needlessly
     large for something that's just a small preview thumbnail. */
  function generateThumbnail() {
    var THUMB_W = 320, THUMB_H = 200;
    var ids = getAllIds();
    if (!ids.length) return null;

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < ids.length; i++) {
      var c = cards[ids[i]];
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x + c.w > maxX) maxX = c.x + c.w;
      if (c.y + c.h > maxY) maxY = c.y + c.h;
    }
    var boardW = Math.max(maxX - minX, 1) * 1.15;
    var boardH = Math.max(maxY - minY, 1) * 1.15;
    var midX = (minX + maxX) / 2;
    var midY = (minY + maxY) / 2;
    var scale = Math.min(THUMB_W / boardW, THUMB_H / boardH);

    var canvas = document.createElement('canvas');
    canvas.width = THUMB_W;
    canvas.height = THUMB_H;
    var ctx = canvas.getContext('2d');
    /* Read the theme's real surface color rather than hardcoding dark —
       same technique drawMinimap() (ui.js) already uses for its own
       viewport-indicator color, so a light theme gets a light-toned
       thumbnail background instead of a dark one baked in regardless. */
    var bg = getComputedStyle(document.documentElement).getPropertyValue('--color-surface').trim() || '#0E0E10';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, THUMB_W, THUMB_H);

    for (var j = 0; j < ids.length; j++) {
      var card = cards[ids[j]];
      var color = card.type === 'note'  ? '#4CAF82'
                : card.type === 'video' ? '#F0A500'
                : card.type === 'gif'   ? '#4A9EFF'
                : card.type === 'audio' ? '#9D7FFF'
                : card.type === 'color' ? (card.color || '#DCDCE8')
                : '#DCDCE8';
      var rx = (THUMB_W / 2) + (card.x - midX) * scale;
      var ry = (THUMB_H / 2) + (card.y - midY) * scale;
      var rw = Math.max(2, card.w * scale);
      var rh = Math.max(2, card.h * scale);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(rx, ry, rw, rh);
    }
    ctx.globalAlpha = 1;

    return canvas.toDataURL('image/jpeg', 0.6);
  }

  /* Export board/selection as PNG — unlike generateThumbnail() above
     (deliberately simplified colored rectangles, tiny and fast, run on
     every save), this draws each card's REAL content: the actual
     image/video/gif pixels via drawImage, a note's actual text
     (manually wrapped — canvas has no built-in text-wrap), a color
     card's actual fill. Capped to MAX_EXPORT_DIM on the long edge so a
     sprawling board doesn't produce a multi-hundred-megapixel canvas
     (Chromium has real per-canvas pixel limits, and nothing needs a
     print-resolution export of a reference board). Falls back to a
     plain labeled rectangle for card types with no single obvious
     "real content" to rasterize (url/file/model3d/audio/unknown) , 
     still useful as a layout reference, just not pixel-faithful. */
  var MAX_EXPORT_DIM = 4096;
  var EXPORT_PADDING = 40;

  function wrapText(ctx, text, maxWidth) {
    var words = (text || '').split(/\s+/);
    var lines = [];
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  /* Issue 69: the sizes an export will have, so the Export dialog can show them and the real export uses the same numbers.
     opts.scale  how many times the board's own size (1 is the old behaviour), still capped at MAX_EXPORT_DIM on the long side
     opts.bounds a world rectangle {minX,minY,maxX,maxY} to export instead of every card (the part you are looking at) */
  function exportGeometry(ids, opts) {
    opts = opts || {};
    var relevant = [];
    for (var i = 0; i < ids.length; i++) {
      var c = cards[ids[i]];
      if (c) relevant.push(c);
    }
    var scratchBounds = (typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.getStrokesWorldBounds && !opts.selectionOnly && opts.drawings !== false)
      ? KanvazScratchBoard.getStrokesWorldBounds() : null;
    if (!opts.bounds && !relevant.length && !scratchBounds) return null;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    var pad = (typeof opts.padding === 'number' && opts.padding >= 0) ? Math.min(opts.padding, 1000) : EXPORT_PADDING;
    if (opts.bounds) {
      minX = opts.bounds.minX; minY = opts.bounds.minY; maxX = opts.bounds.maxX; maxY = opts.bounds.maxY; pad = 0;
    } else {
      for (var j = 0; j < relevant.length; j++) {
        var card = relevant[j];
        if (card.x < minX) minX = card.x;
        if (card.y < minY) minY = card.y;
        if (card.x + card.w > maxX) maxX = card.x + card.w;
        if (card.y + card.h > maxY) maxY = card.y + card.h;
      }
      if (scratchBounds) {
        if (scratchBounds.minX < minX) minX = scratchBounds.minX;
        if (scratchBounds.minY < minY) minY = scratchBounds.minY;
        if (scratchBounds.maxX > maxX) maxX = scratchBounds.maxX;
        if (scratchBounds.maxY > maxY) maxY = scratchBounds.maxY;
      }
    }
    var boardW = (maxX - minX) + pad * 2;
    var boardH = (maxY - minY) + pad * 2;
    if (!(boardW > 0) || !(boardH > 0)) return null;
    var mult = (typeof opts.scale === 'number' && opts.scale > 0) ? Math.min(opts.scale, 8) : 1;
    var scale = Math.min(mult, MAX_EXPORT_DIM / Math.max(boardW, boardH));
    return { relevant: relevant, minX: minX, minY: minY, pad: pad, scale: scale, scratch: !!scratchBounds || !!opts.bounds,
             width: Math.max(1, Math.round(boardW * scale)), height: Math.max(1, Math.round(boardH * scale)) };
  }
  /* The pixel size an export would have, or null when there is nothing to export. */
  function exportMeasure(ids, opts) { var g = exportGeometry(ids, opts); return g ? { width: g.width, height: g.height } : null; }

  function generateExportCanvas(ids, opts) {
    opts = opts || {};
    var geo = exportGeometry(ids, opts);
    if (!geo) return null;
    var relevant = geo.relevant, minX = geo.minX, minY = geo.minY, scale = geo.scale, EXPORT_PAD = geo.pad;
    var canvas = document.createElement('canvas');
    canvas.width = geo.width;
    canvas.height = geo.height;
    var ctx = canvas.getContext('2d');
    var bg = exportBackground(opts);
    var ink = KanvazEncode.inkFor(bg);
    if (!opts.transparent) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    /* Reading order (top-to-bottom, left-to-right) so overlapping cards
       stack the same way they visually do on the real board (z-order
       isn't captured here, this is a flat export, not a live scene). */
    relevant.sort(function(a, b) { return (a.z || 0) - (b.z || 0); });

    for (var k = 0; k < relevant.length; k++) {
      var card2 = relevant[k];
      var rx = (card2.x - minX + EXPORT_PAD) * scale;
      var ry = (card2.y - minY + EXPORT_PAD) * scale;
      var rw = card2.w * scale;
      var rh = card2.h * scale;
      var el = document.getElementById(card2.id);
      var mediaEl = el ? el.querySelector('img, video') : null;

      if ((card2.type === 'image' || card2.type === 'gif') && mediaEl && mediaEl.tagName === 'IMG' && mediaEl.complete) {
        try { ctx.drawImage(mediaEl, rx, ry, rw, rh); } catch (e) { /* tainted/broken image — fall through to placeholder below */ }
      } else if (card2.type === 'video' && mediaEl && mediaEl.tagName === 'VIDEO' && mediaEl.readyState >= 2) {
        try { ctx.drawImage(mediaEl, rx, ry, rw, rh); } catch (e) { /* same fallback */ }
      } else if (card2.type === 'color') {
        ctx.fillStyle = card2.color || '#888888';
        ctx.fillRect(rx, ry, rw, rh);
      } else if (card2.type === 'note' || card2.type === 'text') {
        ctx.fillStyle = card2.type === 'note' ? 'rgba(157,127,255,0.12)' : 'rgba(0,0,0,0)';
        if (card2.type === 'note') ctx.fillRect(rx, ry, rw, rh);
        ctx.fillStyle = ink;
        var fontSize = Math.max(10, Math.round(14 * scale));
        ctx.font = fontSize + 'px sans-serif';
        var lines = wrapText(ctx, card2.text || '', rw - 16 * scale);
        for (var li = 0; li < lines.length && li * (fontSize * 1.3) < rh - 16 * scale; li++) {
          ctx.fillText(lines[li], rx + 8 * scale, ry + 8 * scale + (li + 1) * fontSize * 1.3);
        }
      } else {
        /* Placeholder for url/file/model3d/audio/unknown/plugin types. */
        ctx.fillStyle = 'rgba(220,220,232,0.08)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = 'rgba(220,220,232,0.3)';
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.fillStyle = ink;
        ctx.font = Math.max(9, Math.round(11 * scale)) + 'px sans-serif';
        ctx.fillText(getCardTypeLabel(card2), rx + 8 * scale, ry + 20 * scale);
      }
    }

    /* Scratch Board content, composited last so it sits above every card
       — matches how #scratch-strokes-canvas always renders above cards
       live (see scratch-board.js). Same minX/minY/scale this function
       already computed for cards, so everything lands in one shared,
       correctly-scaled coordinate space. */
    if (!opts.selectionOnly && opts.drawings !== false && typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.exportRenderStrokes && KanvazScratchBoard.getStrokeCount() > 0) {
      KanvazScratchBoard.exportRenderStrokes(ctx, function(pt) {
        return { x: (pt.x - minX + EXPORT_PAD) * scale, y: (pt.y - minY + EXPORT_PAD) * scale };
      });
    }

    return canvas;
  }

  /* The colour painted behind: the one picked in the Export window, or the board's own. */
  function exportBackground(opts) {
    if (opts.background && /^#[0-9a-f]{6}$/i.test(opts.background)) return opts.background;
    return getComputedStyle(document.documentElement).getPropertyValue('--color-surface').trim() || '#1A1A22';
  }

  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function pixelsOf(cv) { return cv.getContext('2d').getImageData(0, 0, cv.width, cv.height); }
  function greyCanvas(cv) { var d = pixelsOf(cv); KanvazEncode.greyscale(d.data); cv.getContext('2d').putImageData(d, 0, 0); return cv; }
  function xml(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* SVG: cards become real shapes, text stays text, pictures go inside as PNG, and the board drawings go in as one picture
     (they are painted by the drawing tool, which only knows how to draw on a canvas). Laid out in the same pixels as the PNG. */
  function generateExportSvg(ids, opts) {
    var geo = exportGeometry(ids, opts);
    if (!geo) return null;
    var k = geo.scale, W = geo.width, H = geo.height, bg = exportBackground(opts), ink = KanvazEncode.inkFor(bg);
    var measure = canvasOf(1, 1).getContext('2d'), body = [];
    var list = geo.relevant.slice().sort(function(a, b) { return (a.z || 0) - (b.z || 0); });
    function n(v) { return Math.round(v * 100) / 100; }
    function rect(x, y, w, h, fill, extra) { body.push('<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" fill="' + xml(fill) + '"' + (extra || '') + '/>'); }
    function text(x, y, size, str) { body.push('<text x="' + n(x) + '" y="' + n(y) + '" font-family="sans-serif" font-size="' + size + '" fill="' + ink + '" xml:space="preserve">' + xml(str) + '</text>'); }
    function image(x, y, w, h, url) { body.push('<image x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" preserveAspectRatio="none" href="' + url + '"/>'); }
    for (var i = 0; i < list.length; i++) {
      var c = list[i], x = (c.x - geo.minX + geo.pad) * k, y = (c.y - geo.minY + geo.pad) * k, w = c.w * k, h = c.h * k;
      var el = document.getElementById(c.id), m = el ? el.querySelector('img, video') : null, url = null;
      var still = (c.type === 'image' || c.type === 'gif') && m && m.tagName === 'IMG' && m.complete;
      var film = c.type === 'video' && m && m.tagName === 'VIDEO' && m.readyState >= 2;
      if (still || film) {
        try {
          var nw = (still ? m.naturalWidth : m.videoWidth) || Math.round(w), nh = (still ? m.naturalHeight : m.videoHeight) || Math.round(h);
          var fit = Math.min(1, MAX_EXPORT_DIM / Math.max(nw, nh));
          var tmp = canvasOf(Math.max(1, Math.round(nw * fit)), Math.max(1, Math.round(nh * fit)));
          tmp.getContext('2d').drawImage(m, 0, 0, tmp.width, tmp.height);
          url = tmp.toDataURL('image/png');
        } catch (e) { url = null; }
      }
      if (url) image(x, y, w, h, url);
      else if (c.type === 'color') rect(x, y, w, h, c.color || '#888888');
      else if (c.type === 'note' || c.type === 'text') {
        if (c.type === 'note') rect(x, y, w, h, '#9D7FFF', ' fill-opacity="0.12"');
        var fs = Math.max(10, Math.round(14 * k));
        measure.font = fs + 'px sans-serif';
        var lines = wrapText(measure, c.text || '', w - 16 * k);
        for (var li = 0; li < lines.length && li * (fs * 1.3) < h - 16 * k; li++) text(x + 8 * k, y + 8 * k + (li + 1) * fs * 1.3, fs, lines[li]);
      } else {
        rect(x, y, w, h, '#808080', ' fill-opacity="0.12" stroke="#808080" stroke-opacity="0.5"');
        text(x + 8 * k, y + 20 * k, Math.max(9, Math.round(11 * k)), getCardTypeLabel(c));
      }
    }
    if (!opts.selectionOnly && opts.drawings !== false && typeof KanvazScratchBoard !== 'undefined' && KanvazScratchBoard.exportRenderStrokes && KanvazScratchBoard.getStrokeCount() > 0) {
      var layer = canvasOf(W, H);
      KanvazScratchBoard.exportRenderStrokes(layer.getContext('2d'), function(pt) { return { x: (pt.x - geo.minX + geo.pad) * k, y: (pt.y - geo.minY + geo.pad) * k }; });
      image(0, 0, W, H, layer.toDataURL('image/png'));
    }
    var out = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
    if (opts.greyscale) out += '<filter id="grey"><feColorMatrix type="saturate" values="0"/></filter><g filter="url(#grey)">';
    if (!opts.transparent) out += '<rect width="' + W + '" height="' + H + '" fill="' + bg + '"/>';
    out += body.join('\n') + (opts.greyscale ? '</g>' : '') + '</svg>\n';
    return out;
  }

  /* One icon file holding a square picture for each size. The board is fitted inside each square, never stretched. */
  function buildIco(src, sizes, bg) {
    var jobs = sizes.map(function(size) {
      var c = canvasOf(size, size), g = c.getContext('2d');
      if (bg) { g.fillStyle = bg; g.fillRect(0, 0, size, size); }
      var fit = Math.min(size / src.width, size / src.height), w = src.width * fit, h = src.height * fit;
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, (size - w) / 2, (size - h) / 2, w, h);
      var b64 = c.toDataURL('image/png').split(',')[1], raw = atob(b64), bytes = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      return { size: size, png: bytes };
    });
    return KanvazEncode.ico(jobs);
  }

  var EXPORT_FORMATS = ['png', 'jpeg', 'webp', 'pdf', 'svg', 'ico', 'bmp'];

  /* Makes the file and resolves to {format, dataUrl}, or null when there is nothing to export. Saving is separate, so the
     tests can read exactly the bytes that would be written. */
  function buildExportFile(ids, format, opts) {
    opts = opts || {};
    var fmt = EXPORT_FORMATS.indexOf(format) !== -1 ? format : 'png';
    var depth = (fmt === 'png' && (opts.depth === 24 || opts.depth === 8)) || (fmt === 'bmp' && opts.depth === 8) ? opts.depth : 0;
    var opaque = fmt === 'jpeg' || fmt === 'pdf' || fmt === 'bmp' || depth === 24;
    var o = { scale: opts.scale, bounds: opts.bounds, selectionOnly: opts.selectionOnly, padding: opts.padding, drawings: opts.drawings,
              background: opts.background, greyscale: opts.greyscale, transparent: !!opts.transparent && !opaque };
    function done(url) { return { format: fmt, dataUrl: url }; }
    if (fmt === 'svg') {
      var doc = generateExportSvg(ids, o);
      return Promise.resolve(doc ? done(KanvazEncode.dataUrl(new TextEncoder().encode(doc), 'image/svg+xml')) : null);
    }
    if (fmt === 'ico') { o.scale = 1; o.transparent = true; }
    var canvas = generateExportCanvas(ids, o);
    if (!canvas) return Promise.resolve(null);
    if (o.greyscale) greyCanvas(canvas);
    if (fmt === 'ico') {
      var sizes = (opts.icoSizes && opts.icoSizes.length) ? opts.icoSizes : [16, 32, 48, 256];
      var behind = opts.transparent ? null : exportBackground(opts);
      if (behind && o.greyscale) behind = KanvazEncode.inkFor(behind) === '#000000' ? '#dddddd' : '#222222';
      return Promise.resolve(done(KanvazEncode.dataUrl(buildIco(canvas, sizes, behind), 'image/x-icon')));
    }
    var q = (typeof opts.quality === 'number' && opts.quality > 0) ? Math.min(1, opts.quality) : 0.92;
    if (fmt === 'jpeg' || fmt === 'pdf') return Promise.resolve(done(canvas.toDataURL('image/jpeg', q)));
    if (fmt === 'webp') return Promise.resolve(done(canvas.toDataURL('image/webp', q)));
    if (fmt === 'bmp') {
      return Promise.resolve(done(KanvazEncode.dataUrl(KanvazEncode.bmp(pixelsOf(canvas).data, canvas.width, canvas.height, depth || 24), 'image/bmp')));
    }
    if (depth) {
      return KanvazEncode.png(pixelsOf(canvas).data, canvas.width, canvas.height, depth).then(function(bytes) { return done(KanvazEncode.dataUrl(bytes, 'image/png')); });
    }
    return Promise.resolve(done(canvas.toDataURL('image/png')));
  }

  /* format: 'png' (default), 'jpeg', 'webp', 'pdf', 'svg', 'ico' or 'bmp'. */
  function exportAsImage(ids, format, opts) {
    var name = (ids.length === 1 && cards[ids[0]] && cards[ids[0]].name) || 'board';
    function fail(msg) { if (typeof KanvazUI !== 'undefined') KanvazUI.toast(msg, 'error'); }
    return buildExportFile(ids, format, opts).then(function(file) {
      if (!file) { fail('Nothing to export'); return null; }
      if (typeof KanvazBridge === 'undefined' || !KanvazBridge.exportImageSave) return null;
      /* A PDF is built from a JPEG of the board in the main process (pdf-writer.js). */
      return KanvazBridge.exportImageSave(name, file.dataUrl, file.format).then(function(res) {
        if (!res || res.cancelled) return;
        if (!res.ok) { fail('Export failed: ' + (res.error || 'unknown error')); return; }
        if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Exported as ' + file.format.toUpperCase());
      });
    }).catch(function(e) {
      console.error('[Kanvaz] export failed:', e);
      fail('Export failed: ' + (e && e.message ? e.message : 'unknown error'));
    });
  }

  /* Export-as-format converter (cardToExportCanvas, canvasToBmpDataUrl,
     exportCardsAsFormat) moved to cards-export.js (v9.7.0) — the first
     piece split out of this file since it only ever needed the public
     KanvazCards.getCard() API, not this closure's private `cards`
     object. The exported exportCardsAsFormat below is now a thin
     delegate so every external caller (app.js) is unaffected. */

  /* ── Nudge (arrow keys) ── */

  var nudgeTimer = null;

  function nudge(id, dx, dy) {
    var card = cards[id];
    if (!card || card.pinned) return;
    card.x += dx;
    card.y += dy;
    var el = document.getElementById(id);
    if (el) {
      el.style.left = card.x + 'px';
      el.style.top  = card.y + 'px';
    }
    KanvazApp.markDirty();

    /* Debounced history push — wait 300ms after last nudge before
       recording, so holding an arrow key doesn't flood the undo stack
       with 50 entries of 1px moves. */
    if (nudgeTimer) clearTimeout(nudgeTimer);
    nudgeTimer = setTimeout(function() {
      nudgeTimer = null;
      KanvazHistory.push();
      emitCardEvent('cardUpdate', card);
    }, 300);
  }

  /* ── Align (multi-select) ──
     Photoshop/Illustrator-style: align every selected card's edge or
     center to the shared bounding box of the whole selection. Pinned
     cards are skipped (same "don't move a pinned card" rule nudge()
     already enforces) but still count toward the bounding box, so
     aligning around a pinned anchor card works as expected. One
     history push for the whole operation, not per-card — matches
     deleteMultiple()'s own convention for bulk operations. */
  function alignCards(ids, mode) {
    if (!ids || ids.length < 2) return;
    var relevant = [];
    for (var i = 0; i < ids.length; i++) {
      var c = cards[ids[i]];
      if (c) relevant.push(c);
    }
    if (relevant.length < 2) return;

    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (var j = 0; j < relevant.length; j++) {
      var r = relevant[j];
      if (r.x < minX) minX = r.x;
      if (r.x + r.w > maxX) maxX = r.x + r.w;
      if (r.y < minY) minY = r.y;
      if (r.y + r.h > maxY) maxY = r.y + r.h;
    }

    var changed = false;
    for (var k = 0; k < relevant.length; k++) {
      var card = relevant[k];
      if (card.pinned) continue;
      var newX = card.x, newY = card.y;
      if (mode === 'left') newX = minX;
      else if (mode === 'right') newX = maxX - card.w;
      else if (mode === 'center-h') newX = minX + (maxX - minX - card.w) / 2;
      else if (mode === 'top') newY = minY;
      else if (mode === 'bottom') newY = maxY - card.h;
      else if (mode === 'middle-v') newY = minY + (maxY - minY - card.h) / 2;

      if (newX !== card.x || newY !== card.y) {
        card.x = newX;
        card.y = newY;
        var el = document.getElementById(card.id);
        if (el) {
          el.style.left = newX + 'px';
          el.style.top = newY + 'px';
        }
        changed = true;
      }
    }

    if (changed) {
      KanvazApp.markDirty();
      KanvazHistory.push();
    }
  }

  /* Distribute evenly (axis: 'h' or 'v') — keeps the two outermost cards
     fixed and spaces every card between them so the GAPS are equal,
     matching Figma/Illustrator's "Distribute spacing" rather than
     "Distribute centers" (the more common expectation for reference
     boards, where cards are usually different sizes). Needs 3+ cards:
     with exactly 2 there's only one gap, nothing to make even. */
  function distributeCards(ids, axis) {
    if (!ids || ids.length < 3) return;
    var relevant = [];
    for (var i = 0; i < ids.length; i++) {
      var c = cards[ids[i]];
      if (c && !c.pinned) relevant.push(c);
    }
    if (relevant.length < 3) return;

    var sizeKey = axis === 'h' ? 'w' : 'h';
    var posKey = axis === 'h' ? 'x' : 'y';
    relevant.sort(function(a, b) { return a[posKey] - b[posKey]; });

    var first = relevant[0];
    var last = relevant[relevant.length - 1];
    var span = (last[posKey] + last[sizeKey]) - first[posKey];
    var totalSize = 0;
    for (var j = 0; j < relevant.length; j++) totalSize += relevant[j][sizeKey];
    var gap = (span - totalSize) / (relevant.length - 1);

    var changed = false;
    var cursor = first[posKey];
    for (var k = 0; k < relevant.length; k++) {
      var card = relevant[k];
      var newPos = (k === 0) ? card[posKey] : cursor;
      if (newPos !== card[posKey]) {
        card[posKey] = newPos;
        var el = document.getElementById(card.id);
        if (el) el.style[axis === 'h' ? 'left' : 'top'] = newPos + 'px';
        changed = true;
      }
      cursor = card[posKey] + card[sizeKey] + gap;
    }

    if (changed) {
      KanvazApp.markDirty();
      KanvazHistory.push();
    }
  }

  /* Card grouping (Ctrl+G / Ctrl+Shift+G) — a persistent grouping, unlike
     the transient multi-selection above: clicking any member later
     re-selects the whole group (see the world mousedown handler), and
     dragging any member already moves the whole group for free via the
     existing multi-select group-drag in startDrag(). Deliberately just
     a shared `groupId` string on each card, no separate group entity to
     keep in sync, "every card with this id" IS the group. */
  function getGroupMembers(groupId) {
    if (!groupId) return [];
    var allIds = getAllIds();
    var members = [];
    for (var i = 0; i < allIds.length; i++) {
      var c = cards[allIds[i]];
      if (c && c.groupId === groupId) members.push(allIds[i]);
    }
    return members;
  }

  function groupCards(ids) {
    if (!ids || ids.length < 2) return;
    var groupId = 'group-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var changed = false;
    for (var i = 0; i < ids.length; i++) {
      var c = cards[ids[i]];
      if (c) { c.groupId = groupId; changed = true; }
    }
    if (changed) {
      KanvazApp.markDirty();
      KanvazHistory.push();
      if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Grouped ' + ids.length + ' cards');
    }
  }

  /* Ungroups every group touched by the given ids — if the selection
     spans two different existing groups, both are dissolved, matching
     Illustrator's own "Ungroup acts on every selected group" behavior
     rather than picking just one arbitrarily. */
  function ungroupCards(ids) {
    if (!ids || !ids.length) return;
    var groupIdsToClear = {};
    for (var i = 0; i < ids.length; i++) {
      var c = cards[ids[i]];
      if (c && c.groupId) groupIdsToClear[c.groupId] = true;
    }
    var keys = Object.keys(groupIdsToClear);
    if (!keys.length) return;
    var allIds = getAllIds();
    var changed = false;
    for (var j = 0; j < allIds.length; j++) {
      var card = cards[allIds[j]];
      if (card && card.groupId && groupIdsToClear[card.groupId]) {
        card.groupId = null;
        changed = true;
      }
    }
    if (changed) {
      KanvazApp.markDirty();
      KanvazHistory.push();
      if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Ungrouped');
    }
  }

  /* Every card id currently on the board, in no particular order — a
     thin wrapper so callers (the canvas right-click menu's "Tidy up
     board") don't need their own reference to the module-private
     `cards` object. */
  function getAllIds() {
    return Object.keys(cards);
  }

  /* Isolate View (Shift+I) — Maya/Blender's own "hide everything except
     what's selected, then bring it all back" toggle. Applied purely as a
     DOM class (.card-isolated-hidden, see main.css) rather than any
     stored id list: exiting just strips the class from whatever
     currently has it, which stays correct even if a card was created or
     deleted while isolated — no stale-id bookkeeping to get wrong. */
  function isIsolateActive() {
    return isolateActive;
  }

  function toggleIsolate() {
    if (isolateActive) exitIsolate();
    else enterIsolate();
  }

  function enterIsolate() {
    var selected = getSelectedIds();
    if (!selected.length) {
      if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Select one or more cards first', 'error');
      return;
    }
    var selectedSet = {};
    for (var i = 0; i < selected.length; i++) selectedSet[selected[i]] = true;
    var allIds = getAllIds();
    for (var j = 0; j < allIds.length; j++) {
      if (!selectedSet[allIds[j]]) {
        var el = document.getElementById(allIds[j]);
        if (el) el.classList.add('card-isolated-hidden');
      }
    }
    isolateActive = true;
    if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Isolate view on \u2014 Shift+I to exit, or the lock in the corner for MoodLock');
    if (typeof KanvazApp !== 'undefined' && KanvazApp.syncMoodLockControl) KanvazApp.syncMoodLockControl();
  }

  /* MoodLock stepping (app.js): show exactly these cards and hide every other one, whether or not
     Isolate View was already on. Same DOM-class mechanism as enterIsolate, no selection needed. */
  function isolateOnly(ids) {
    var keep = {};
    for (var i = 0; i < ids.length; i++) keep[ids[i]] = true;
    var allIds = getAllIds();
    for (var j = 0; j < allIds.length; j++) {
      var el = document.getElementById(allIds[j]);
      if (!el) continue;
      if (keep[allIds[j]]) el.classList.remove('card-isolated-hidden');
      else el.classList.add('card-isolated-hidden');
    }
    isolateActive = true;
    if (typeof KanvazApp !== 'undefined' && KanvazApp.syncMoodLockControl) KanvazApp.syncMoodLockControl();
  }

  function exitIsolate() {
    var hidden = document.querySelectorAll('.card-isolated-hidden');
    for (var i = 0; i < hidden.length; i++) hidden[i].classList.remove('card-isolated-hidden');
    isolateActive = false;
    if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Isolate view off');
    if (typeof KanvazApp !== 'undefined' && KanvazApp.syncMoodLockControl) KanvazApp.syncMoodLockControl();
  }

  /* Tidy up — packs cards into a grid, closest thing this app has to
     Miro/Figma's "Tidy up" or Blender's "Arrange". Sorts by current
     reading order (top-to-bottom, then left-to-right) so the resulting
     grid roughly preserves the layout's existing sense of order instead
     of scrambling it, then lays cards out in a roughly square grid sized
     off the LARGEST card in the set — every cell is uniform, so a mix of
     card sizes doesn't overlap, at the cost of extra whitespace around
     smaller cards. Anchored at the selection's own top-left corner
     rather than some fixed board origin, so tidying a group in the
     middle of a busy board doesn't relocate it across the canvas. */
  var TIDY_GAP = 24;
  function tidyUp(ids) {
    if (!ids || ids.length < 2) return;
    var relevant = [];
    for (var i = 0; i < ids.length; i++) {
      var c = cards[ids[i]];
      if (c && !c.pinned) relevant.push(c);
    }
    if (relevant.length < 2) return;

    relevant.sort(function(a, b) { return (a.y - b.y) || (a.x - b.x); });

    var originX = Infinity, originY = Infinity, maxW = 0, maxH = 0;
    for (var j = 0; j < relevant.length; j++) {
      if (relevant[j].x < originX) originX = relevant[j].x;
      if (relevant[j].y < originY) originY = relevant[j].y;
      if (relevant[j].w > maxW) maxW = relevant[j].w;
      if (relevant[j].h > maxH) maxH = relevant[j].h;
    }

    var columns = Math.max(1, Math.ceil(Math.sqrt(relevant.length)));
    var cellW = maxW + TIDY_GAP;
    var cellH = maxH + TIDY_GAP;
    var changed = false;

    for (var k = 0; k < relevant.length; k++) {
      var card = relevant[k];
      var row = Math.floor(k / columns);
      var col = k % columns;
      var newX = originX + col * cellW;
      var newY = originY + row * cellH;
      if (newX !== card.x || newY !== card.y) {
        card.x = newX;
        card.y = newY;
        var el = document.getElementById(card.id);
        if (el) {
          el.style.left = newX + 'px';
          el.style.top = newY + 'px';
        }
        changed = true;
      }
    }

    if (changed) {
      KanvazApp.markDirty();
      KanvazHistory.push();
    }
  }

  /* ── Send to back ── */

  function sendToBack(id) {
    var card = cards[id];
    if (!card) return;
    card.z = --backCounter;
    var el = document.getElementById(id);
    if (el) el.style.zIndex = zFor(card);
    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
  }

  /* ── Flip ── */

  function flipCard(id, axis) {
    var card = cards[id];
    if (!card) return;
    /* Only visual media cards can be flipped — note/color/audio/text have
       no img/video element and flipping them would just corrupt flipH/
       flipV state that never gets used. */
    if (card.type === 'note' || card.type === 'color' || card.type === 'audio' || card.type === 'url' || card.type === 'file' || card.type === 'text') return;
    if (!card.flipH) card.flipH = false;
    if (!card.flipV) card.flipV = false;
    if (axis === 'h') card.flipH = !card.flipH;
    if (axis === 'v') card.flipV = !card.flipV;
    var el = document.getElementById(id);
    if (el) {
      var sx = card.flipH ? -1 : 1;
      var sy = card.flipV ? -1 : 1;
      var media = el.querySelector('img, video');
      if (media) media.style.transform = 'scale(' + sx + ',' + sy + ')';
      /* Audit fix: the annotation overlay is a SIBLING of the media
         element, not a child, so it was never touched by the transform
         above — circle a detail, flip the card, and the circle stays
         put while the image mirrors under it, now marking the wrong
         spot. Applying the identical transform to the overlay canvas
         flips the drawn pixels right along with the image, with no
         need to re-project the stored stroke coordinates. */
      var annotCanvas = el.querySelector('.annotation-canvas');
      if (annotCanvas) annotCanvas.style.transform = 'scale(' + sx + ',' + sy + ')';
    }
    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
  }

  /* ── Direct transform edit (Properties panel's X/Y/W/H fields) ──
     `patch` supplies only the keys the user actually changed (e.g. just
     {x: 120}), so this only touches what's given rather than requiring
     every field on every call. Mirrors resetSize()'s own pattern for
     applying a size change: clamp to the same CARD_MIN_W/H floor the
     drag-resize handles already enforce, rescale the annotation overlay
     via KanvazAnnotate.resize() when the size actually changes (same as
     resetSize — an annotation layer sized for the OLD dimensions would
     otherwise misalign the moment the card resizes), markDirty + push
     history once for the whole patch rather than per-field. */
  function setTransform(id, patch, persist) {
    var card = cards[id];
    if (!card || !patch) return;
    var el = document.getElementById(id);

    if (typeof patch.x === 'number' && isFinite(patch.x)) {
      card.x = patch.x;
      if (el) el.style.left = card.x + 'px';
    }
    if (typeof patch.y === 'number' && isFinite(patch.y)) {
      card.y = patch.y;
      if (el) el.style.top = card.y + 'px';
    }

    if (typeof patch.rot === 'number' && isFinite(patch.rot)) {
      card.rot = normAngle(patch.rot);
      applyRot(el, card);
    }

    var sizeChanged = false;
    if (typeof patch.w === 'number' && isFinite(patch.w)) {
      card.w = Math.max(CARD_MIN_W, Math.round(patch.w));
      if (el) el.style.width = card.w + 'px';
      sizeChanged = true;
    }
    if (typeof patch.h === 'number' && isFinite(patch.h)) {
      card.h = Math.max(CARD_MIN_H, Math.round(patch.h));
      if (el) el.style.height = card.h + 'px';
      sizeChanged = true;
    }
    if (sizeChanged && typeof KanvazAnnotate !== 'undefined') {
      KanvazAnnotate.resize(id, card.w, card.h);
    }

    /* persist:false (drag-to-scrub Properties panel fields — see
       properties.js) applies the live value every tick, same as any
       other caller, but skips markDirty/history/emitCardEvent on every
       single pixel of mouse movement, same reasoning as nudge()'s own
       debounce just above: recording 60 history entries for one drag
       gesture would flood undo. The scrub handler calls this once more
       with persist left at its default (true) on mouseup for the real
       commit. */
    if (persist === false) return;

    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
  }

  /* ── Reset size to natural dimensions capped at 600px ── */

  function resetSize(id) {
    var card = cards[id];
    if (!card) return;
    /* Issue 26: Reset size starts from the CROPPED pixel size, so it never
       quietly un-crops the card. */
    var nat = KanvazCropUtils.croppedSize(card.naturalW || card.w, card.naturalH || card.h, card.crop);
    var w = Math.min(nat.w, KanvazMedia.MAX_DROP_WIDTH);
    var ratio = w / nat.w;
    var h = Math.round(nat.h * ratio);
    card.w = w;
    card.h = h;
    var el = document.getElementById(id);
    if (el) {
      el.style.width  = w + 'px';
      el.style.height = h + 'px';
    }
    if (typeof KanvazAnnotate !== 'undefined') {
      KanvazAnnotate.resize(id, Math.round(w), Math.round(h));
    }
    KanvazApp.markDirty();
    KanvazHistory.push();
    emitCardEvent('cardUpdate', card);
  }

  /* ── 3D render-mode picker ──
     Direct feedback: give the Normal/Wireframe/Matcap/Reset-Camera
     controls a second way in besides hovering the card's own toolbar , 
     a right-click context menu entry, same "already-live model3dInstances
     controls object, no separate state to keep in sync" approach
     properties.js's own 3D View section already uses. Modeled on
     showOpacityPicker's popover pattern just below. */
  function showModel3DModePicker(id, x, y) {
    var existing = document.getElementById('model3d-mode-picker');
    if (existing) existing.parentNode.removeChild(existing);

    var card = cards[id];
    if (!card) return;
    var controls = getModel3DControls(id);
    if (!controls) return;

    var picker = document.createElement('div');
    picker.id = 'model3d-mode-picker';
    picker.style.cssText = [
      'position:fixed',
      'left:' + x + 'px',
      'top:' + y + 'px',
      'background:var(--color-surface)',
      'border:1px solid var(--color-border-2)',
      'border-radius:8px',
      'padding:10px',
      'z-index:20001',
      'box-shadow:0 8px 24px rgba(0,0,0,0.6)',
      'min-width:200px'
    ].join(';');

    var label = document.createElement('div');
    label.style.cssText = 'font-size:11px;color:var(--color-text-3);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.06em;';
    label.textContent = '3D View';
    picker.appendChild(label);

    var modeRow = document.createElement('div');
    modeRow.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;';
    var modes = KanvazModel3DModes.list();
    var pAvail = controls.getModeAvailability ? controls.getModeAvailability() : null;
    var pGroup = null;
    for (var i = 0; i < modes.length; i++) {
      (function(modeKey, modeLabel, modeTitle, modeGroup) {
        if (modeGroup !== pGroup) {
          pGroup = modeGroup;
          var gh = document.createElement('div');
          gh.textContent = modeGroup;
          gh.style.cssText = 'grid-column:1 / -1;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:var(--color-text-3);';
          modeRow.appendChild(gh);
        }
        var isOn = (card.renderMode || 'normal') === modeKey;
        var av = pAvail && pAvail[modeKey];
        var off = !!(av && !av.ok);
        var btn = document.createElement('button');
        btn.textContent = modeLabel;
        btn.title = off ? av.reason : modeTitle;
        btn.disabled = off;
        btn.style.cssText = 'padding:5px 4px;background:' + (isOn ? 'var(--color-accent-bg)' : 'var(--color-surface-2)') + ';border:1px solid ' + (isOn ? 'var(--color-accent)' : 'var(--color-border-2)') + ';border-radius:5px;color:' + (isOn ? 'var(--color-accent)' : 'var(--color-text-2)') + ';font-family:var(--font-ui);font-size:11px;cursor:' + (off ? 'not-allowed' : 'pointer') + ';' + (off ? 'opacity:0.4;' : '');
        btn.onclick = function() {
          controls.setRenderMode(modeKey);
          if (picker.parentNode) picker.parentNode.removeChild(picker);
        };
        modeRow.appendChild(btn);
      })(modes[i][0], modes[i][1], modes[i][2], modes[i][3]);
    }
    picker.appendChild(modeRow);

    var resetBtn = document.createElement('button');
    resetBtn.textContent = 'Reset Camera';
    resetBtn.style.cssText = 'width:100%;padding:6px;background:none;border:1px solid var(--color-border-2);border-radius:5px;color:var(--color-text-2);font-family:var(--font-ui);font-size:12px;cursor:pointer;';
    resetBtn.onclick = function() {
      controls.resetCamera();
      if (picker.parentNode) picker.parentNode.removeChild(picker);
    };
    picker.appendChild(resetBtn);

    document.body.appendChild(picker);

    setTimeout(function() {
      document.addEventListener('mousedown', function closePicker(e) {
        if (!picker.contains(e.target)) {
          if (picker.parentNode) picker.parentNode.removeChild(picker);
          document.removeEventListener('mousedown', closePicker);
        }
      });
    }, 50);
  }

  /* ── Opacity picker ── */

  function showOpacityPicker(id, x, y) {
    var existing = document.getElementById('opacity-picker');
    if (existing) existing.parentNode.removeChild(existing);

    var card = cards[id];
    if (!card) return;
    var currentOpacity = card.opacity !== undefined ? card.opacity : 1.0;

    var picker = document.createElement('div');
    picker.id = 'opacity-picker';
    picker.style.cssText = [
      'position:fixed',
      'left:' + x + 'px',
      'top:' + y + 'px',
      'background:var(--color-surface)',
      'border:1px solid var(--color-border-2)',
      'border-radius:8px',
      'padding:12px 14px',
      'z-index:20001',
      'box-shadow:0 8px 24px rgba(0,0,0,0.6)',
      'min-width:180px'
    ].join(';');

    var label = document.createElement('div');
    label.style.cssText = 'font-size:11px;color:var(--color-text-3);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.06em;';
    label.textContent = 'Opacity';
    picker.appendChild(label);

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:10px;';

    var slider = document.createElement('input');
    slider.type = 'range';
    slider.min = 0.1;
    slider.max = 1.0;
    slider.step = 0.05;
    slider.value = currentOpacity;
    slider.style.cssText = 'flex:1;accent-color:var(--color-accent);';

    var valLabel = document.createElement('span');
    valLabel.style.cssText = 'font-family:var(--font-mono);font-size:11px;color:var(--color-text-2);min-width:32px;text-align:right;';
    valLabel.textContent = Math.round(currentOpacity * 100) + '%';

    slider.oninput = function() {
      var val = parseFloat(slider.value);
      card.opacity = val;
      valLabel.textContent = Math.round(val * 100) + '%';
      var el = document.getElementById(id);
      if (el) el.style.opacity = val;
      KanvazApp.markDirty();
    };

    row.appendChild(slider);
    row.appendChild(valLabel);
    picker.appendChild(row);
    document.body.appendChild(picker);

    /* Auto-close on outside click */
    setTimeout(function() {
      document.addEventListener('mousedown', function closePicker(e) {
        if (!picker.contains(e.target)) {
          if (picker.parentNode) picker.parentNode.removeChild(picker);
          document.removeEventListener('mousedown', closePicker);
          KanvazHistory.push();
          emitCardEvent('cardUpdate', card);
        }
      });
    }, 50);
  }

  /* ── Share to board picker (v6.4.0) ──
     Lists every OTHER board (the active one is excluded — you already
     have this card here) and drops a shared instance onto whichever one
     is clicked. Modeled directly on showOpacityPicker's popover pattern
     just above. */
  function showShareToBoardPicker(id, x, y) {
    var existing = document.getElementById('share-board-picker');
    if (existing) existing.parentNode.removeChild(existing);

    var card = cards[id];
    if (!card) return;
    if (typeof KanvazBoards === 'undefined' || !KanvazBoards.listBoardsInfo) return;

    var allBoards = KanvazBoards.listBoardsInfo();
    var others = allBoards.filter(function(b) { return !b.active; });

    var picker = document.createElement('div');
    picker.id = 'share-board-picker';
    picker.style.cssText = [
      'position:fixed',
      'left:' + x + 'px',
      'top:' + y + 'px',
      'background:var(--color-surface)',
      'border:1px solid var(--color-border-2)',
      'border-radius:8px',
      'padding:8px',
      'z-index:20001',
      'box-shadow:0 8px 24px rgba(0,0,0,0.6)',
      'min-width:180px',
      'max-height:280px',
      'overflow-y:auto'
    ].join(';');

    var label = document.createElement('div');
    label.style.cssText = 'font-size:11px;color:var(--color-text-3);margin:2px 6px 8px;text-transform:uppercase;letter-spacing:0.06em;';
    label.textContent = 'Share to board';
    picker.appendChild(label);

    if (!others.length) {
      var empty = document.createElement('div');
      empty.style.cssText = 'font-size:12px;color:var(--color-text-3);padding:6px;';
      empty.textContent = 'No other boards yet, create one first.';
      picker.appendChild(empty);
    }

    for (var oi = 0; oi < others.length; oi++) {
      (function(b) {
        var row = document.createElement('div');
        row.style.cssText = 'padding:7px 8px;border-radius:5px;cursor:pointer;font-size:13px;color:var(--color-text);';
        row.textContent = b.name;
        row.onmouseenter = function() { row.style.background = 'var(--color-surface-2)'; };
        row.onmouseleave = function() { row.style.background = 'transparent'; };
        row.onclick = function() {
          var result = shareCardToBoard(id, b.id);
          if (picker.parentNode) picker.parentNode.removeChild(picker);
          if (result.ok) {
            KanvazHistory.push();
            KanvazUI.toast('Shared to "' + b.name + '"', 'success');
          } else {
            KanvazUI.toast(result.error || 'Could not share this card', 'error');
          }
        };
        picker.appendChild(row);
      })(others[oi]);
    }

    document.body.appendChild(picker);

    setTimeout(function() {
      document.addEventListener('mousedown', function closePicker(e) {
        if (!picker.contains(e.target)) {
          if (picker.parentNode) picker.parentNode.removeChild(picker);
          document.removeEventListener('mousedown', closePicker);
        }
      });
    }, 50);
  }

  /* ── Select all ── */

  function selectAll() {
    var ids = Object.keys(cards);
    if (!ids.length) return;
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) el.classList.add('selected');
    }
    multiSelectedIds = ids.slice();
    selectedId = ids[ids.length - 1];
    KanvazUI.toast('All ' + ids.length + ' cards selected');
    emitSelectionChange();
  }

  function deselectAll() {
    clearSelectionVisuals();
    selectedId = null;
    multiSelectedIds = [];
    emitSelectionChange();
  }

  /* Dev Mode — bulk-generate N synthetic note cards for stress-testing
     render/scroll/zoom performance at scale. Deliberately bypasses
     createNote()'s per-card selectCard()/focus()/history-push, doing
     that N times for N=50-100 would thrash badly. One history push,
     one render pass, at the end. */
  function generateTestCards(n, baseX, baseY) {
    var cols = Math.max(1, Math.ceil(Math.sqrt(n)));
    for (var i = 0; i < n; i++) {
      var id = nextId();
      var col = i % cols;
      var row = Math.floor(i / cols);
      var card = {
        id: id, type: 'note', dataUrl: null,
        name: 'Test card ' + (i + 1),
        path: null,
        x: baseX + col * 280, y: baseY + row * 200,
        w: 240, h: 160, z: ++zCounter, pinned: false,
        text: 'Generated test card #' + (i + 1) + ' for stress-testing.',
        annotations: [],
        tags: [], properties: {}, mapPosition: null,
        url: null, color: null, mimeType: null
      };
      cards[id] = card;
      renderCard(card);
    }
    updateEmptyState();
    updateCount();
    if (typeof KanvazHistory !== 'undefined') KanvazHistory.push();
  }

  return {
    init:              init,
    createFromMedia:   createFromMedia,
    createFromDataUrl: createFromDataUrl,
    createNote:        createNote,
    createTextCard:    createTextCard,
    toggleCardInSelection: toggleCardInSelection,
    setCardStack: setCardStack,
    createFrame:       createFrame,
    createColorCard:   createColorCard,
    createUrlCard:     createUrlCard,
    createFileRefCard: createFileRefCard,
    createFileRefCardAtPath: createFileRefCardAtPath,
    isTextPreviewPath: isTextPreviewPath,
    isPdfPath: isPdfPath,
    rebuildFileCardPreview: rebuildFileCardPreview,
    isAdobePath: isAdobePath,
    isHdrPath: isHdrPath,
    isKraPath: isKraPath,
    isReferencePath: isReferencePath,
    isKraPath: isKraPath,
    createPluginCard: createPluginCard,
    generateTestCards: generateTestCards,
    selectCard:        selectCard,
    selectAll:         selectAll,
    setMultiSelection: setMultiSelection,
    deselectAll:       deselectAll,
    deleteCard:        deleteCard,
    deleteCardImmediate: deleteCardImmediate,
    deleteSelected:    deleteSelected,
    updateCardData:    updateCardData,
    setTags:           setTags,
    getAllTags:        collectAllTags,
    getRecentTags:     function() { return recentTags.slice(); },
    setTagsMultiple:   setTagsMultiple,
    search:            search,
    startRenameCard:   startRenameCard,
    deleteMultiple:    deleteMultiple,
    duplicateCard:     duplicateCard,
    duplicateSelected: duplicateSelected,
    copySelected:      copySelected,
    pasteCards:        pasteCards,
    isCardClipboardMarker: isCardClipboardMarker,
    createCardFromSerialized: createCardFromSerialized,
    shareCardToBoard:  shareCardToBoard,
    unlinkSharedCard:  unlinkSharedCard,
    showShareToBoardPicker: showShareToBoardPicker,
    togglePin:         togglePin,
    togglePinSelected: togglePinSelected,
    bringToFront:      bringToFront,
    sendToBack:        sendToBack,
    flipCard:          flipCard,
    resetSize:         resetSize,
    setTransform:      setTransform,
    alignCards:        alignCards,
    distributeCards:   distributeCards,
    tidyUp:            tidyUp,
    getAllIds:         getAllIds,
    toggleIsolate:     toggleIsolate,
    isolateOnly:       isolateOnly,
    isIsolateActive:   isIsolateActive,
    groupCards:        groupCards,
    ungroupCards:      ungroupCards,
    getGroupMembers:   getGroupMembers,
    toggleCardVisibility: toggleCardVisibility,
    toggleHighlight:   toggleHighlight,
    renderLayersInto:  renderLayersInto,
    reorderLayers:     reorderLayers,
    showOpacityPicker: showOpacityPicker,
    showModel3DModePicker: showModel3DModePicker,
    getModelUpAxis: getModelUpAxis,
    setModelUpAxis: setModelUpAxis,
    stepVideoFrame:    stepVideoFrame,
    toggleOnionSkin:   toggleOnionSkin,
    isOnionSkinOn:     isOnionSkinOn,
    toggleObjectFit:   toggleObjectFit,
    setAdjustment:     setAdjustment,
    setCrop:           setCrop,
    getCrop:           getCrop,
    setTextFontSize:   setTextFontSize,
    setTextColor:      setTextColor,
    showSpeedPicker:   showSpeedPicker,
    refreshAnnotationDot: refreshAnnotationDot,
    nudge:             nudge,
    serialise:         serialise,
    serialiseForHistory: serialiseForHistory,
    deserialise:       deserialise,
    clearAll:          clearAll,
    resetSessionState: resetSessionState,
    getAll:            getAll,
    generateThumbnail: generateThumbnail,
    generateExportCanvas: generateExportCanvas,
    exportAsImage:     exportAsImage,
    buildExportFile:   buildExportFile,
    exportMeasure:     exportMeasure,
    exportCardsAsFormat: function(ids, format, quality, scale) { return KanvazCardsExport.exportCardsAsFormat(ids, format, quality, scale); },
    getSelected:       function() { return selectedId; },
    getSelectedIds:    getSelectedIds,
    getCard:           getCard,
    getCardTypeLabel:  getCardTypeLabel,
    snapToGrid:        snapToGrid,
    getModel3DControls: getModel3DControls,
    applyPreviewQuality: applyPreviewQuality,
    createModelFromLink: createModelFromLink,
    getRenderModes: function() { return KanvazModel3DModes.list(); },
    getModel3DThumbnail: function(id) { return model3DThumbCache[id] || null; }
  };

})();
