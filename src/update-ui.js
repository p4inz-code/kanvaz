/* update-ui.js — the update card.

   One small card in the bottom-right corner that walks through the whole update: available, downloading
   (a real progress bar with size, speed and time left, and a Cancel button), ready, and installing. It never
   blocks the board. Restarting asks about unsaved changes first, saves if you choose, then shows a short
   "Updating" screen while the installer runs silently and Kanvaz opens again by itself.

   main.js sends the real numbers (percent, transferred, total, bytesPerSecond); update-format.js turns them
   into words. Nothing is downloaded until the person presses Download. */

var KanvazUpdateUI = (function() {

  var card = null;
  var version = '';
  var state = 'idle';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function btn(label, kind, fn) {
    var b = el('button', 'upd-btn' + (kind ? ' ' + kind : ''), label);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }

  function release() { return 'https://github.com/p4inz-code/kanvaz/releases/latest'; }

  function ensure() {
    if (card) return card;
    card = el('div', 'update-card');
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    document.body.appendChild(card);
    return card;
  }

  function show(title, body, extra, buttons) {
    var c = ensure();
    c.innerHTML = '';
    var head = el('div', 'upd-title', title);
    c.appendChild(head);
    if (body) c.appendChild(el('div', 'upd-body', body));
    if (extra) c.appendChild(extra);
    var row = el('div', 'upd-row');
    for (var i = 0; i < buttons.length; i++) row.appendChild(buttons[i]);
    c.appendChild(row);
    /* Re-trigger the arrival motion only when the card first appears. */
    if (!c.classList.contains('on')) { void c.offsetWidth; c.classList.add('on'); }
  }

  function hide() {
    if (!card) return;
    var c = card;
    c.classList.remove('on');
    state = 'idle';
    setTimeout(function() { if (c.parentNode && !c.classList.contains('on')) c.parentNode.removeChild(c); if (card === c && !c.classList.contains('on')) card = null; }, 320);
  }

  /* Progress is one line: a thin track with a solid fill that follows each progress event (a short linear
     transition keeps it reactive without gliding on its own). The speed is shown beside it in MB/s. */
  function setLine(wrap, pct, speedText) {
    var f = wrap.firstChild;
    f.style.transform = 'scaleX(' + (pct / 100) + ')';
    wrap.setAttribute('aria-valuenow', String(pct));
    /* The head rides the end of the line like a marker on a ruler and carries the live speed. */
    var head = wrap.querySelector('.upd-head');
    if (head) {
      head.style.left = pct + '%';
      head.classList.toggle('flip', pct > 78);
      var lab = head.firstChild;
      if (lab) lab.textContent = (speedText ? speedText + '  ' : '') + pct + '%';
    }
  }

  function bar(pct, indeterminate) {
    var wrap = el('div', 'upd-line' + (indeterminate ? ' indeterminate' : ''));
    wrap.setAttribute('role', 'progressbar');
    wrap.setAttribute('aria-valuemin', '0');
    wrap.setAttribute('aria-valuemax', '100');
    wrap.appendChild(el('i'));
    if (!indeterminate) {
      var head = el('b', 'upd-head');
      head.appendChild(el('span'));
      wrap.appendChild(head);
    }
    if (!indeterminate) setLine(wrap, pct);
    /* A measuring scale under the line: ticks every 5 percent, a taller one every 25, numbered. */
    var meter = el('div', 'upd-meter');
    meter.appendChild(wrap);
    if (!indeterminate) {
      var scale = el('div', 'upd-scale');
      var marks = ['0', '25', '50', '75', '100'];
      for (var mi = 0; mi < marks.length; mi++) scale.appendChild(el('span', '', marks[mi]));
      meter.appendChild(scale);
    }
    return meter;
  }

  /* ── States ── */

  function available(v) {
    version = v || '';
    state = 'available';
    show('Kanvaz ' + (version ? version + ' ' : '') + 'is available',
      'Download it now. Your boards are not touched, and nothing installs until you say so.', null, [
        btn('Download', 'primary', function() { startDownload(); }),
        btn("What's new", '', function() { KanvazUI.confirmExternalLink(release()); }),
        btn('Later', 'quiet', hide)
      ]);
  }

  function startDownload() {
    state = 'downloading';
    progress({ percent: 0 });
    KanvazBridge.downloadUpdate();
  }

  function progress(p) {
    if (state !== 'downloading') { state = 'downloading'; }
    var F = KanvazUpdateFormat;
    var pct = F.percent(p);
    var title = 'Downloading Kanvaz ' + (version || 'update') + '… ' + pct + '%';
    var c = ensure();
    var existingBar = c.querySelector('.upd-line');
    if (existingBar && c.querySelector('.upd-title') && c.dataset.mode === 'downloading') {
      /* Update in place so the line fills without the card being rebuilt on every step. */
      setLine(existingBar, pct, F.speed(p.bytesPerSecond));
      c.querySelector('.upd-title').textContent = title;
      var detail = c.querySelector('.upd-body');
      if (detail) detail.setAttribute('aria-live', 'off');   /* the progress bar carries the number; reading every step aloud is noise */
      if (detail) detail.textContent = F.line(p) || 'Starting…';
      return;
    }
    c.dataset.mode = 'downloading';
    show(title, F.line(p) || 'Starting…', bar(pct), [
      btn('Cancel', 'quiet', function() { KanvazBridge.cancelUpdateDownload(); })
    ]);
  }

  function cancelled() {
    if (card) card.dataset.mode = '';
    available(version);
  }

  function ready(v) {
    version = v || version;
    state = 'ready';
    if (card) card.dataset.mode = '';
    show('Kanvaz ' + (version ? version + ' ' : '') + 'is ready to install',
      'Kanvaz closes, updates and opens again by itself in a few seconds. Or keep working: it installs the next time you close Kanvaz.', null, [
        btn('Restart now', 'primary', restart),
        btn('Later', 'quiet', hide)
      ]);
  }

  function error(message) {
    if (state === 'idle' && !card) return;   /* a failed manual check is shown in About, not here */
    state = 'error';
    if (card) card.dataset.mode = '';
    show("Couldn't update Kanvaz", message || 'Something went wrong while downloading. Your boards are fine.', null, [
      btn('Try again', 'primary', function() { startDownload(); }),
      btn('Open the release page', '', function() { KanvazUI.confirmExternalLink(release()); }),
      btn('Close', 'quiet', hide)
    ]);
  }

  /* ── Restart: save first if there is unsaved work, then a short "Updating" screen ── */

  function restart() {
    var dirty = typeof KanvazApp !== 'undefined' && KanvazApp.isDirty && KanvazApp.isDirty();
    if (!dirty) { doInstall(); return; }
    KanvazUI.showDialog(
      'Save before restarting?',
      'This board has unsaved changes. Save it, and Kanvaz restarts to update.',
      [
        { label: 'Save and restart', cls: 'primary', action: function() {
            /* Restart only after the board is really on disk. saveBoard answers through a callback, and a cancelled Save dialog or a
               failed write answers false, in which case Kanvaz stays open and the update waits. */
            KanvazBoards.saveBoard(function(ok) {
              if (!ok) return;
              if (KanvazBridge.clearRecovery) KanvazBridge.clearRecovery();
              doInstall();
            });
        } },
        { label: 'Not now', cls: '' }
      ]
    );
  }

  function doInstall() {
    installing();
    KanvazBridge.installUpdate();
  }

  function installing() {
    state = 'installing';
    var o = document.getElementById('update-overlay');
    if (!o) {
      o = el('div', 'update-overlay');
      o.id = 'update-overlay';
      o.appendChild(el('div', 'upd-o-title', 'Updating Kanvaz'));
      o.appendChild(el('div', 'upd-o-sub', 'Kanvaz closes and opens again by itself.'));
      o.appendChild(bar(0, true));
      document.body.appendChild(o);
      void o.offsetWidth;
    }
    o.classList.add('on');
    if (card) card.classList.remove('on');
  }

  return { available: available, progress: progress, ready: ready, error: error, cancelled: cancelled, installing: installing, hide: hide };

})();
