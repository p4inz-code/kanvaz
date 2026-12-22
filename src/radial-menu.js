/* radial-menu.js (9.9.2) — the radial right-click menu.
   Right-click (or middle-click) on the board opens a wheel of eight actions around the pointer. Move toward a slot
   and let go to pick it (a flick), or tap and click one. Four designs (Pie, Two rings, Tick dial, Card centre), three
   wheels (Actions, Arrange, Style) kept per card type, each wheel opened by its own button, and every slot can be
   changed by drag and drop in Settings, Right-click menu. Shift plus right-click always opens the plain list.
   The geometry (which slot is under the pointer, keeping the wheel on screen) is pure and tested in Node. */

var KanvazRadial = (function() {

  var N = 8;
  var DIMS = [
    { id: 'pie',   name: 'Pie',         R: 132, tk: 118, sp: [54, 112], ic: 84,  hub: 46 },
    { id: 'rings', name: 'Two rings',   R: 110, tk: 98,  sp: [52, 92],  ic: 72,  hub: 44, outerR: [108, 158], outerIc: 134 },
    { id: 'dial',  name: 'Tick dial',   R: 134, tk: 96,  sp: null,      ic: 116, hub: 58 },
    { id: 'card',  name: 'Card centre', R: 146, tk: 130, sp: [62, 122], ic: 96,  hub: 0, cardHub: true }
  ];
  var WHEELS = ['Actions', 'Arrange', 'Style'];
  var TYPES = ['Picture', 'Note', 'Frame', 'Other', 'Board'];

  /* ---------- pure geometry ---------- */
  function slotAtPoint(dx, dy, hubR, count) {
    var d = Math.hypot(dx, dy);
    if (d < hubR) return -1;
    var a = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360;      /* 0 degrees is straight up, clockwise */
    var step = 360 / count;
    return Math.floor(((a + step / 2) % 360) / step);
  }
  function slotAngle(i, count) { return -90 + i * (360 / count); }       /* centre of slot i, standard screen angle */
  function clampCenter(cx, cy, reach, w, h, extraBottom) {
    return { x: Math.max(reach, Math.min(w - reach, cx)), y: Math.max(reach, Math.min(h - reach - (extraBottom || 0), cy)) };
  }
  function ringOfDistance(d, hubR, innerOuter, outerR) {
    if (d < hubR) return -1;
    if (outerR && d >= outerR[0]) return 1;
    return 0;
  }
  function typeGroup(cardType, isFrame) {
    if (!cardType) return 'Board';
    if (isFrame) return 'Frame';
    if (cardType === 'image' || cardType === 'gif' || cardType === 'video') return 'Picture';
    if (cardType === 'note' || cardType === 'text') return 'Note';
    return 'Other';
  }

  /* ---------- the commands a slot can hold ---------- */
  function ids() { return (typeof KanvazCards !== 'undefined') ? KanvazCards.getSelectedIds() : []; }
  function each(fn) { var a = ids(); for (var i = 0; i < a.length; i++) fn(a[i]); }
  function run(id) { if (typeof KanvazCommands !== 'undefined') KanvazCommands.runCommand(id, {}); }
  function world(x, y) { return (typeof KanvazCanvas !== 'undefined') ? KanvazCanvas.screenToWorld(x, y) : { x: 0, y: 0 }; }

  /* Wrap the selected cards in a frame that fits them, behind them. */
  function wrapInFrame() {
    var a = ids(), all = KanvazCards.getAll();
    if (!a.length) return;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < a.length; i++) { var c = all[a[i]]; if (!c) continue; x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + c.w); y1 = Math.max(y1, c.y + c.h); }
    if (x0 > x1) return;
    var f = KanvazCards.createFrame(x0 - 24, y0 - 48);
    KanvazCards.setTransform(f.id, { w: (x1 - x0) + 48, h: (y1 - y0) + 72 });
    KanvazCards.setMultiSelection ? KanvazCards.setMultiSelection(a) : 0;
  }

  var LIB = [
    { id: 'duplicate', label: 'Duplicate', icon: 'copy', run: function() { run('core.duplicateSelected'); } },
    { id: 'delete', label: 'Delete', icon: 'trash-2', run: function() { run('core.deleteSelected'); } },
    { id: 'lock', label: 'Lock', icon: 'pin', run: function() { run('core.togglePinSelected'); } },
    { id: 'crop', label: 'Crop', icon: 'crop', run: function() { run('core.cropSelected'); } },
    { id: 'properties', label: 'Properties', icon: 'sliders-horizontal', run: function() { run('core.openProperties'); } },
    { id: 'connections', label: 'Connections', icon: 'link', run: function() { run('core.openConnections'); } },
    { id: 'frame', label: 'Wrap in frame', icon: 'frame', run: wrapInFrame },
    { id: 'group', label: 'Group', icon: 'layout-grid', run: function() { var a = ids(); if (a.length > 1) KanvazCards.groupCards(a); else if (KanvazUI.toast) KanvazUI.toast('Select two or more cards to group them'); } },
    { id: 'front', label: 'Bring forward', icon: 'arrow-up', run: function() { each(function(i) { KanvazCards.bringToFront(i); }); } },
    { id: 'back', label: 'Send back', icon: 'arrow-left', run: function() { each(function(i) { KanvazCards.sendToBack(i); }); } },
    { id: 'rename', label: 'Rename', icon: 'type', run: function() { var a = ids(); if (a[0]) KanvazCards.startRenameCard(a[0]); } },
    { id: 'rotate', label: 'Rotate 15', icon: 'rotate-cw', run: function() { var all = KanvazCards.getAll(); each(function(i) { var c = all[i]; if (c) KanvazCards.setTransform(i, { rot: ((c.rot || 0) + 15) % 360 }); }); } },
    { id: 'unrotate', label: 'Reset angle', icon: 'rotate-cw', run: function() { each(function(i) { KanvazCards.setTransform(i, { rot: 0 }); }); } },
    { id: 'fit', label: 'Zoom to it', icon: 'maximize', run: function() { run('core.zoomToSelection'); } },
    { id: 'isolate', label: 'Isolate', icon: 'eye-off', run: function() { KanvazCards.toggleIsolate(); } },
    { id: 'highlight', label: 'Highlight', icon: 'star', run: function() { each(function(i) { KanvazCards.toggleHighlight(i); }); } },
    { id: 'hide', label: 'Hide', icon: 'eye-off', run: function() { each(function(i) { KanvazCards.toggleCardVisibility(i); }); } },
    { id: 'copy', label: 'Copy', icon: 'copy', run: function() { KanvazCards.copySelected(); } },
    { id: 'tidy', board: true, label: 'Tidy up', icon: 'layers', run: function() { KanvazCards.tidyUp(ids()); } },
    { id: 'undo', board: true, label: 'Undo', icon: 'undo-2', run: function() { run('core.undo'); } },
    { id: 'newNote', board: true, label: 'New note', icon: 'plus', run: function() { var p = world(last.x, last.y); KanvazCards.createNote(p.x, p.y); } },
    { id: 'newText', board: true, label: 'New text', icon: 'type', run: function() { var p = world(last.x, last.y); KanvazCards.createTextCard(p.x, p.y); } },
    { id: 'newFrame', board: true, label: 'New frame', icon: 'frame', run: function() { var p = world(last.x, last.y); KanvazCards.createFrame(p.x, p.y); } },
    { id: 'selectAll', board: true, label: 'Select all', icon: 'layout-grid', run: function() { run('core.selectAll'); } },
    { id: 'exportBoard', board: true, label: 'Export board', icon: 'download', run: function() { KanvazExportWindow.open(); } },
    { id: 'zoomFit', board: true, label: 'Fit all', icon: 'maximize', run: function() { KanvazCanvas.zoomFit(); } },
    { id: 'map', board: true, label: 'Map view', icon: 'link', run: function() { run('core.toggleMapView'); } },
    { id: 'settings', board: true, label: 'Settings', icon: 'settings', run: function() { run('core.openSettings'); } },
    { id: 'search', board: true, label: 'Search', icon: 'search', run: function() { run('core.searchCards'); } }
  ];
  var BY_ID = {}; for (var li = 0; li < LIB.length; li++) BY_ID[LIB[li].id] = LIB[li];

  var DEFAULT_WHEELS = {
    Picture: { Actions: ['duplicate', 'delete', 'crop', 'properties', 'lock', 'frame', 'rotate', 'fit'], Arrange: ['front', 'back', 'group', 'tidy', 'lock', 'frame', 'duplicate', 'delete'], Style: ['rotate', 'unrotate', 'highlight', 'hide', 'isolate', 'connections', 'properties', 'fit'] },
    Note:    { Actions: ['duplicate', 'delete', 'rename', 'properties', 'lock', 'frame', 'rotate', 'fit'], Arrange: ['front', 'back', 'group', 'tidy', 'lock', 'frame', 'duplicate', 'delete'], Style: ['rename', 'highlight', 'rotate', 'hide', 'isolate', 'connections', 'properties', 'fit'] },
    Frame:   { Actions: ['duplicate', 'delete', 'rename', 'properties', 'lock', 'front', 'back', 'fit'], Arrange: ['front', 'back', 'group', 'tidy', 'lock', 'rename', 'duplicate', 'delete'], Style: ['highlight', 'hide', 'isolate', 'connections', 'properties', 'fit', 'rotate', 'unrotate'] },
    Other:   { Actions: ['duplicate', 'delete', 'properties', 'lock', 'frame', 'rotate', 'fit', 'rename'], Arrange: ['front', 'back', 'group', 'tidy', 'lock', 'frame', 'duplicate', 'delete'], Style: ['highlight', 'hide', 'isolate', 'connections', 'properties', 'fit', 'rotate', 'unrotate'] },
    Board:   { Actions: ['newNote', 'newText', 'newFrame', 'zoomFit', 'undo', 'map', 'search', 'settings'], Arrange: ['selectAll', 'tidy', 'zoomFit', 'undo', 'newNote', 'newFrame', 'map', 'settings'], Style: ['newNote', 'newText', 'newFrame', 'zoomFit', 'map', 'search', 'undo', 'selectAll'] }
  };
  var DEFAULT_OPENERS = { Actions: 'Right', Arrange: 'Off', Style: 'Off' };

  function S() { return (typeof KanvazUI_Extended !== 'undefined' && KanvazUI_Extended.getSettings) ? KanvazUI_Extended.getSettings() : {}; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  /* The saved wheels, cleaned: unknown commands become empty slots and every list is exactly eight long. */
  function wheels() {
    var saved = S().radialWheels, out = clone(DEFAULT_WHEELS);
    if (saved && typeof saved === 'object') {
      for (var t = 0; t < TYPES.length; t++) for (var w = 0; w < WHEELS.length; w++) {
        var l = saved[TYPES[t]] && saved[TYPES[t]][WHEELS[w]];
        if (!Array.isArray(l)) continue;
        var fixed = [];
        for (var i = 0; i < N; i++) fixed.push(typeof l[i] === 'string' && BY_ID[l[i]] ? l[i] : null);
        out[TYPES[t]][WHEELS[w]] = fixed;
      }
    }
    return out;
  }
  function openers() { var o = S().radialOpeners || {}, out = {}; for (var i = 0; i < WHEELS.length; i++) out[WHEELS[i]] = (['Right', 'Middle', 'Off'].indexOf(o[WHEELS[i]]) !== -1) ? o[WHEELS[i]] : DEFAULT_OPENERS[WHEELS[i]]; return out; }

  /* ---------- drawing ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  var svg = null, open = null, last = { x: 0, y: 0 }, handledAt = 0;

  function P(r, a) { var t = a * Math.PI / 180; return [r * Math.cos(t), r * Math.sin(t)]; }
  function arc(r0, r1, a0, a1) {
    var p = [P(r1, a0), P(r1, a1), P(r0, a1), P(r0, a0)], l = a1 - a0 > 180 ? 1 : 0;
    return 'M' + p[0] + ' A' + r1 + ' ' + r1 + ' 0 ' + l + ' 1 ' + p[1] + ' L' + p[2] + ' A' + r0 + ' ' + r0 + ' 0 ' + l + ' 0 ' + p[3] + ' Z';
  }
  function iconG(x, y, name, size) {
    return '<g class="rm-ic" transform="translate(' + (x - size / 2) + ',' + (y - size / 2) + ') scale(' + (size / 24) + ')"><g fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + KanvazIsland.iconMarkup(name) + '</g></g>';
  }
  function marks(x, y, s) {
    var q = s / 2, l = 5;
    return '<path class="rm-cm" d="M' + (x - q) + ' ' + (y - q + l) + 'V' + (y - q) + 'H' + (x - q + l) + 'M' + (x + q - l) + ' ' + (y - q) + 'H' + (x + q) + 'V' + (y - q + l) + 'M' + (x + q) + ' ' + (y + q - l) + 'V' + (y + q) + 'H' + (x + q - l) + 'M' + (x - q + l) + ' ' + (y + q) + 'H' + (x - q) + 'V' + (y + q - l) + '"/>';
  }
  function hubText(idx, deg, name) {
    var w = String(name || '').split(' '), l1 = name, l2 = '';
    if (name && name.length > 9 && w.length > 1) { var m = Math.ceil(w.length / 2); l1 = w.slice(0, m).join(' '); l2 = w.slice(m).join(' '); }
    return '<text class="rm-hm" text-anchor="middle" y="' + (l2 ? -14 : -10) + '">' + (idx || '') + (deg ? '  ' + deg : '') + '</text><text class="rm-hn" text-anchor="middle" y="' + (l2 ? 4 : 10) + '">' + (l1 || '') + '</text>' + (l2 ? '<text class="rm-hn" text-anchor="middle" y="20">' + l2 + '</text>' : '');
  }
  function degOf(k) { var d = k * 45; if (d > 180) d -= 360; return (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toFixed(1) + '°'; }
  function label(id) { return id && BY_ID[id] ? BY_ID[id].label : ''; }

  function ensureSvg() {
    if (svg) return svg;
    svg = document.createElementNS(NS, 'svg'); svg.setAttribute('id', 'radial-menu'); svg.setAttribute('role', 'menu'); svg.setAttribute('aria-label', 'Quick actions');
    document.body.appendChild(svg);
    return svg;
  }

  function show(wheelName, type, cx, cy, by) {
    close();
    var D = DIMS[Math.max(0, ['pie', 'rings', 'dial', 'card'].indexOf(S().radialDesign))] || DIMS[0];
    var set = wheels()[type] || wheels().Board, list = set[wheelName];
    var size = Math.max(0.6, Math.min(1.8, (Number(S().radialSize) || 100) / 100));
    var reach = (D.outerR ? D.outerR[1] + 16 : D.R) * size + 14;
    var pos = clampCenter(cx, cy, reach, window.innerWidth, window.innerHeight, D.cardHub ? 44 : 0);
    ensureSvg();
    var g = '<g transform="translate(' + pos.x + ',' + pos.y + ') scale(' + size + ')"><g class="rm-grp"><circle class="rm-plate" r="' + (D.outerR ? D.outerR[1] + 4 : D.R) + '"/>';
    var k;
    for (k = 0; k < 72; k++) { var an = -90 + k * 5, mj = k % 9 === 0, p0 = P(D.tk, an), p1 = P(D.tk + (mj ? 10 : 5), an); if (D.outerR) { p0 = P(D.tk, an); p1 = P(D.tk + (mj ? 6 : 3), an); } g += '<line class="rm-tk' + (mj ? ' mj' : '') + '" data-t="' + k + '" x1="' + p0[0] + '" y1="' + p0[1] + '" x2="' + p1[0] + '" y2="' + p1[1] + '"/>'; }
    if (D.sp) for (k = 0; k < N; k++) { var sa = -90 + k * 45 + 22.5, s0 = P(D.sp[0], sa), s1 = P(D.sp[1], sa); g += '<line class="rm-sp" x1="' + s0[0] + '" y1="' + s0[1] + '" x2="' + s1[0] + '" y2="' + s1[1] + '"/>'; }
    var second = null;
    if (D.id === 'rings') { var other = wheelName === 'Actions' ? 'Arrange' : 'Actions'; second = set[other]; }
    for (k = 0; k < N; k++) {
      var a = -90 + k * 45, p = P(D.ic, a), id = list[k], emp = !id;
      g += '<g id="rm-s' + k + '" role="menuitem" aria-label="' + (emp ? 'empty' : label(id)) + '" data-k="' + k + '">';
      if (D.id !== 'dial') g += '<path class="rm-tint" d="' + arc(D.sp[0] + 2, D.sp[1], a - 22.5 + 1, a + 22.5 - 1) + '"/>'; else g += '<circle class="rm-tint" cx="' + p[0] + '" cy="' + p[1] + '" r="20"/>';
      if (emp) g += '<path class="rm-emp" d="M' + (p[0] - 4) + ' ' + p[1] + 'H' + (p[0] + 4) + 'M' + p[0] + ' ' + (p[1] - 4) + 'V' + (p[1] + 4) + '"/>'; else g += iconG(p[0], p[1], BY_ID[id].icon, 22) + marks(p[0], p[1], 34);
      g += '</g>';
    }
    if (second) for (k = 0; k < N; k++) {
      var a2 = -90 + k * 45, p2 = P(D.outerIc, a2), id2 = second[k];
      g += '<g id="rm-o' + k + '" role="menuitem" aria-label="' + (id2 ? label(id2) : 'empty') + '" data-o="' + k + '"><path class="rm-tint" d="' + arc(D.outerR[0] + 2, D.outerR[1], a2 - 22.5 + 1, a2 + 22.5 - 1) + '"/>' + (id2 ? iconG(p2[0], p2[1], BY_ID[id2].icon, 20) : '') + '</g>';
    }
    if (D.id === 'dial') { g += '<circle class="rm-ring" r="' + D.tk + '"/>'; }
    g += D.cardHub ? '<rect class="rm-hub" x="-46" y="-30" width="92" height="60"/>' : '<circle class="rm-hub" r="' + D.hub + '"/>';
    g += '<g id="rm-hubt">' + hubText('', '', D.cardHub ? type : wheelName) + '</g></g></g>';
    svg.innerHTML = g;
    svg.style.display = 'block';
    var oldTabs = document.getElementById('radial-tabs'); if (oldTabs) oldTabs.parentNode.removeChild(oldTabs);
    if (D.cardHub) {
      /* Card centre: tabs under the wheel swap which wheel is showing, without closing the menu. */
      var tabs = document.createElement('div'); tabs.id = 'radial-tabs'; tabs.setAttribute('role', 'tablist');
      tabs.style.left = (pos.x - 96) + 'px'; tabs.style.top = (pos.y + (D.R + 6) * size) + 'px';
      for (var wi = 0; wi < WHEELS.length; wi++) (function(wn) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = wn; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(wn === wheelName)); if (wn === wheelName) b.className = 'on';
        b.addEventListener('mousedown', function(ev) { ev.preventDefault(); ev.stopPropagation(); });
        b.addEventListener('click', function(ev) { ev.preventDefault(); ev.stopPropagation(); var o = open; show(wn, type, o.cx, o.cy - 0, o.by); if (open) open.held = false; });
        tabs.appendChild(b);
      })(WHEELS[wi]);
      document.body.appendChild(tabs);
    }
    open = { cx: pos.x, cy: pos.y, size: size, D: D, wheel: wheelName, type: type, list: list, second: second, sel: -1, selOuter: -1, by: by, held: true };
    last = { x: cx, y: cy };
  }

  function choose(k, outer) {
    if (!open) return;
    open.sel = outer ? -1 : k; open.selOuter = outer ? k : -1;
    var i, el;
    for (i = 0; i < N; i++) { el = document.getElementById('rm-s' + i); if (el) el.classList.toggle('on', !outer && i === k && !!open.list[i]); el = document.getElementById('rm-o' + i); if (el) el.classList.toggle('on', !!outer && i === k && !!open.second[i]); }
    var lit = !outer && k >= 0 && open.list[k] ? k : -1, ticks = svg.querySelectorAll('.rm-tk');
    for (i = 0; i < ticks.length; i++) { var ti = Number(ticks[i].getAttribute('data-t')), dd = Math.abs(((ti - (lit < 0 ? 999 : lit * 9) + 36 + 72) % 72) - 36); ticks[i].classList.toggle('lit', lit >= 0 && dd <= 4); ticks[i].classList.toggle('hot', lit >= 0 && dd === 0); }
    var ht = document.getElementById('rm-hubt');
    if (ht) {
      var id = outer ? (k >= 0 ? open.second[k] : null) : (k >= 0 ? open.list[k] : null);
      ht.innerHTML = id ? hubText('0' + (k + 1), degOf(k), label(id)) : hubText('', '', open.D.cardHub ? open.type : open.wheel);
    }
  }

  function pointerTo(e) {
    if (!open) return;
    /* Near a window edge the wheel is moved inward, so the pointer starts off its centre, over a slot. Nothing is chosen until the
       pointer has moved a few pixels from where the click happened, or a quick right-click at the edge would run that slot. */
    if (!open.moved) {
      if (Math.hypot(e.clientX - open.ox, e.clientY - open.oy) < 6) { choose(-1, false); return; }
      open.moved = true;
    }
    var dx = (e.clientX - open.cx) / open.size, dy = (e.clientY - open.cy) / open.size, d = Math.hypot(dx, dy);
    var hubR = open.D.cardHub ? 50 : open.D.hub;
    if (d < hubR) { choose(-1, false); return; }
    var k = slotAtPoint(dx, dy, hubR, N);
    var outer = open.second && d >= open.D.outerR[0];
    if (outer) { choose(open.second[k] ? k : -1, true); return; }
    choose(open.list[k] ? k : -1, false);
  }

  function pick() {
    if (!open) return false;
    var id = open.selOuter >= 0 ? open.second[open.selOuter] : (open.sel >= 0 ? open.list[open.sel] : null);
    if (!id) return false;
    var cmd = BY_ID[id], needsCard = open.type !== 'Board' || !!(cmd && cmd.board);
    close();
    if (needsCard && cmd) { try { cmd.run(); } catch (e) { if (typeof KanvazUI !== 'undefined' && KanvazUI.toast) KanvazUI.toast('That action could not run here.', 'warning'); } }
    return true;
  }

  /* The window for swallowing the system's own contextmenu event counts from when the wheel closes, not from when it opened: a
     slow right-click (holding for a second) used to let the old list menu pop up after the pick. */
  function close() { handledAt = Date.now(); if (svg) { svg.style.display = 'none'; svg.innerHTML = ''; } var tb = document.getElementById('radial-tabs'); if (tb && tb.parentNode) tb.parentNode.removeChild(tb); open = null; }

  /* ---------- opening it ---------- */
  function cardUnder(target) {
    var c = target && target.closest ? target.closest('.card') : null;
    if (!c || !c.dataset.cardId) return null;
    var card = KanvazCards.getAll()[c.dataset.cardId];
    return card ? { id: card.id, card: card } : null;
  }

  function begin(e, button) {
    var tn = button === 2 ? 'Right' : 'Middle', o = openers(), w = null, i;
    for (i = 0; i < WHEELS.length; i++) if (o[WHEELS[i]] === tn) { w = WHEELS[i]; break; }
    if (!w) return false;
    var hit = cardUnder(e.target), type = hit ? typeGroup(hit.card.type, !!hit.card.frame) : 'Board';
    if (hit) {
      var sel = KanvazCards.getSelectedIds();
      if (sel.indexOf(hit.id) === -1) KanvazCards.selectCard(hit.id);
    } else if (KanvazCards.deselectAll && button === 2) { /* an empty spot: keep the selection for Board actions */ }
    last = { x: e.clientX, y: e.clientY };
    show(w, type, e.clientX, e.clientY, button);
    if (open) { open.ox = e.clientX; open.oy = e.clientY; open.moved = false; }
    pointerTo(e);
    handledAt = Date.now();
    return true;
  }

  function onDown(e) {
    var s = S();
    if (open) {
      /* A tap opened it: this click picks the slot under the pointer, or closes the menu. */
      if (e.button === 0) { e.preventDefault(); e.stopPropagation(); pointerTo(e); if (!pick()) close(); return; }
      close(); return;
    }
    if ((e.button !== 2 && e.button !== 1) || s.contextStyle === 'list' || e.shiftKey) return;
    /* Issue 66: a mouse button the person gave to pan, zoom or box-select belongs to that, not to the wheel. */
    if (typeof KanvazCanvas !== 'undefined' && KanvazCanvas.isBoundGesture && KanvazCanvas.isBoundGesture(e)) return;
    var t = e.target;
    if (!t || !t.closest || !t.closest('#canvas-container')) return;
    if (t.closest('#island, #stroke-style-bar, .rt-bar, #minimap-wrap, select')) return;
    /* A field you are typing in keeps its own right-click. A note or text card that is just sitting on the board
       does not: its text area covers the whole card, so the wheel has to open on it. */
    var field = t.closest('input, textarea, [contenteditable="true"]');
    if (field && (document.activeElement === field || !field.closest('.card'))) return;
    if (document.body.classList.contains('presentation') || document.body.classList.contains('moodlock')) return;
    if (e.button === 1) e.preventDefault();
    if (begin(e, e.button)) { e.stopPropagation(); if (e.button === 2) e.preventDefault(); }
  }

  function onMove(e) { if (open) pointerTo(e); }
  function onUp(e) {
    if (open) handledAt = Date.now();
    if (!open || !open.held || open.by !== e.button) return;
    open.held = false;
    if (S().radialFlick !== false && (open.sel >= 0 || open.selOuter >= 0)) pick();
  }
  function onKey(e) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (/^[1-8]$/.test(e.key)) { e.preventDefault(); choose(Number(e.key) - 1, false); if (open && !open.held) pick(); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); choose(open.sel < 0 ? 0 : (open.sel + 1) % N, false); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); choose(open.sel < 0 ? N - 1 : (open.sel + N - 1) % N, false); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
  }
  /* The old list menu must not also open for the same right-click. */
  function onContext(e) {
    if (open || Date.now() - handledAt < 700) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
  }

  function init() {
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mouseup', onUp, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('contextmenu', onContext, true);
    document.addEventListener('auxclick', function(e) { if (e.button === 1 && Date.now() - handledAt < 700) e.preventDefault(); }, true);
    window.addEventListener('blur', close);
  }

  /* ---------- the editor in Settings: drag a command onto a slot ---------- */
  var edit = { wheel: 'Actions', type: 'Picture', sel: -1 };
  function saveWheels(w) { if (typeof KanvazUI_Extended !== 'undefined') KanvazUI_Extended.updateSettings({ radialWheels: w }); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  var editCleanup = null;
  function renderEditor(host) {
    if (editCleanup) { editCleanup(); editCleanup = null; }
    host.innerHTML = '';
    var all = wheels(), cur = all[edit.type][edit.wheel];
    function seg(arr, val, key) {
      var w = el('div', 'sw-seg'); w.setAttribute('role', 'radiogroup');
      for (var i = 0; i < arr.length; i++) (function(v) { var b = el('button', v === val ? 'on' : '', v); b.type = 'button'; b.onclick = function() { edit[key] = v; edit.sel = -1; renderEditor(host); }; w.appendChild(b); })(arr[i]);
      return w;
    }
    var top = el('div', 'rme-top'); top.appendChild(seg(WHEELS, edit.wheel, 'wheel')); top.appendChild(seg(TYPES, edit.type, 'type')); host.appendChild(top);
    var svgE = document.createElementNS(NS, 'svg'); svgE.setAttribute('viewBox', '-118 -118 236 236'); svgE.setAttribute('class', 'rme-wheel'); svgE.setAttribute('aria-label', 'Wheel editor');
    var s = '';
    for (var k = 0; k < N; k++) {
      var a = -90 + k * 45, c = P(70, a), n = P(106, a), id = cur[k];
      s += '<path class="rme-w' + (id ? '' : ' e') + (k === edit.sel ? ' sel' : '') + '" data-slot="' + k + '" tabindex="0" role="button" aria-label="Slot ' + (k + 1) + ': ' + (id ? label(id) : 'empty') + '" d="' + arc(40, 98, a - 22.5 + 1, a + 22.5 - 1) + '"/>' + (id ? iconG(c[0], c[1], BY_ID[id].icon, 22) : '') + '<text class="rme-n" x="' + n[0] + '" y="' + (n[1] + 4) + '" text-anchor="middle">' + (k + 1) + '</text>';
    }
    s += '<text class="rme-c" text-anchor="middle" y="4">' + (edit.sel >= 0 ? (cur[edit.sel] ? label(cur[edit.sel]) : 'Empty') : 'Pick a slot') + '</text>';
    svgE.innerHTML = s; host.appendChild(svgE);
    host.appendChild(el('div', 'sw-h', 'Drag a command onto a slot. Drag a slot onto another to swap. Drag a slot back to the list to empty it. Or click a slot, then click a command.'));
    var lib = el('div', 'rme-lib');
    for (var i = 0; i < LIB.length; i++) { var b = el('button', 'rme-cmd'); b.type = 'button'; b.setAttribute('data-cmd', LIB[i].id); b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + KanvazIsland.iconMarkup(LIB[i].icon) + '</svg><span>' + LIB[i].label + '</span>'; lib.appendChild(b); }
    host.appendChild(lib);
    var reset = el('button', 'sw-btn', 'Reset these wheels'); reset.type = 'button'; reset.onclick = function() { saveWheels(null); renderEditor(host); }; host.appendChild(reset);

    function setSlot(i, id) { var w = wheels(), l = w[edit.type][edit.wheel], j = l.indexOf(id); if (id && j > -1 && j !== i) l[j] = l[i]; l[i] = id; saveWheels(w); renderEditor(host); }
    var drag = null;
    function down(e) {
      if (e.button !== 0) return;
      var slot = e.target.closest('[data-slot]'), cmd = e.target.closest('[data-cmd]');
      if (!slot && !cmd) return;
      drag = { slot: slot ? Number(slot.getAttribute('data-slot')) : null, cmd: cmd ? cmd.getAttribute('data-cmd') : null, x: e.clientX, y: e.clientY, g: null, moved: false };
    }
    function move(e) {
      if (!drag) return;
      if (!drag.g) {
        if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 6) return;
        var id = drag.cmd || cur[drag.slot]; if (!id) { drag = null; return; }
        drag.id = id; drag.g = el('div', 'rme-ghost', label(id)); document.body.appendChild(drag.g); drag.moved = true;
      }
      drag.g.style.left = (e.clientX + 12) + 'px'; drag.g.style.top = (e.clientY + 12) + 'px';
      var ws = host.querySelectorAll('.rme-w.drop'); for (var i = 0; i < ws.length; i++) ws[i].classList.remove('drop');
      var t = document.elementFromPoint(e.clientX, e.clientY), sl = t && t.closest ? t.closest('[data-slot]') : null; if (sl) sl.classList.add('drop');
    }
    function up(e) {
      if (!drag) return;
      var d = drag; drag = null;
      if (!d.g) { if (d.slot !== null && d.cmd === null) { edit.sel = d.slot; renderEditor(host); } else if (d.cmd && edit.sel >= 0) setSlot(edit.sel, d.cmd); return; }
      d.g.parentNode.removeChild(d.g);
      var t = document.elementFromPoint(e.clientX, e.clientY), sl = t && t.closest ? t.closest('[data-slot]') : null;
      if (sl) { var i = Number(sl.getAttribute('data-slot')); if (d.slot !== null) { var w = wheels(), l = w[edit.type][edit.wheel], tmp = l[i]; l[i] = l[d.slot]; l[d.slot] = tmp; saveWheels(w); renderEditor(host); } else setSlot(i, d.cmd); }
      else if (d.slot !== null && t && t.closest && t.closest('.rme-lib')) setSlot(d.slot, null);
      else renderEditor(host);
    }
    host.addEventListener('mousedown', down);
    document.addEventListener('mousemove', move, true);
    document.addEventListener('mouseup', up, true);
    editCleanup = function() { host.removeEventListener('mousedown', down); document.removeEventListener('mousemove', move, true); document.removeEventListener('mouseup', up, true); };
  }

  var api = { init: init, show: show, close: close, renderEditor: renderEditor, wheels: wheels, openers: openers, slotAtPoint: slotAtPoint, slotAngle: slotAngle, clampCenter: clampCenter, typeGroup: typeGroup, ringOfDistance: ringOfDistance, LIB: LIB, DEFAULT_WHEELS: DEFAULT_WHEELS, WHEELS: WHEELS, TYPES: TYPES, DIMS: DIMS, isOpen: function() { return !!open; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
