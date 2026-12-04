/* crop-dialog.js — the Crop dialog for image and GIF cards (issue 26).

   A modal, not an on-canvas mode: it adds no tool state to canvas.js's input
   handling. It shows the WHOLE uncropped picture over a checkerboard with a
   crop rectangle on top. Drag a corner or an edge to resize it, drag inside it
   to move it, drag outside it to draw a new one. Enter applies, Esc cancels.
   Nothing is written to the card until Apply, and Apply is one undo step.

   The maths lives in crop-utils.js; this file is only the DOM and the pointer
   handling. */

var KanvazCropDialog = (function() {

  var current = null;

  var HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function open(cardId) {
    if (current) return;
    if (typeof KanvazCards === 'undefined') return;
    var card = KanvazCards.getCard(cardId);
    if (!card || (card.type !== 'image' && card.type !== 'gif') || !card.dataUrl) return;

    var start = KanvazCards.getCrop(cardId);
    var rect = start ? { x: start.x, y: start.y, w: start.w, h: start.h } : { x: 0, y: 0, w: 1, h: 1 };
    var natW = 0, natH = 0, dispW = 0, dispH = 0;

    var overlay = el('div', 'crop-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Crop picture');
    var panel = el('div', 'crop-panel');
    var head = el('div', 'crop-head');
    head.appendChild(el('div', 'crop-title', 'Crop picture'));
    var readout = el('div', 'crop-readout', '');
    head.appendChild(readout);
    panel.appendChild(head);

    var stage = el('div', 'crop-stage');
    var frame = el('div', 'crop-frame');
    var img = document.createElement('img');
    img.className = 'crop-img';
    img.draggable = false;
    img.alt = '';
    frame.appendChild(img);

    var box = el('div', 'crop-box');
    box.appendChild(el('div', 'crop-guide crop-guide-v1'));
    box.appendChild(el('div', 'crop-guide crop-guide-v2'));
    box.appendChild(el('div', 'crop-guide crop-guide-h1'));
    box.appendChild(el('div', 'crop-guide crop-guide-h2'));
    for (var i = 0; i < HANDLES.length; i++) {
      var hd = el('div', 'crop-handle crop-handle-' + HANDLES[i]);
      hd.setAttribute('data-h', HANDLES[i]);
      box.appendChild(hd);
    }
    frame.appendChild(box);
    stage.appendChild(frame);
    panel.appendChild(stage);

    panel.appendChild(el('div', 'crop-hint', 'Drag a corner or edge to crop. Drag inside to move. Enter applies, Esc cancels.'));

    var actions = el('div', 'crop-actions');
    var resetBtn = el('button', 'crop-btn', 'Reset crop');
    resetBtn.type = 'button';
    var spacer = el('div', 'crop-spacer');
    var cancelBtn = el('button', 'crop-btn', 'Cancel');
    cancelBtn.type = 'button';
    var applyBtn = el('button', 'crop-btn crop-btn-primary', 'Apply');
    applyBtn.type = 'button';
    actions.appendChild(resetBtn);
    actions.appendChild(spacer);
    actions.appendChild(cancelBtn);
    actions.appendChild(applyBtn);
    panel.appendChild(actions);
    overlay.appendChild(panel);

    function isFull(r) {
      return r.x <= 1e-6 && r.y <= 1e-6 && r.w >= 1 - 1e-6 && r.h >= 1 - 1e-6;
    }

    function render() {
      box.style.left = (rect.x * 100) + '%';
      box.style.top = (rect.y * 100) + '%';
      box.style.width = (rect.w * 100) + '%';
      box.style.height = (rect.h * 100) + '%';
      if (natW && natH) {
        var size = KanvazCropUtils.croppedSize(natW, natH, isFull(rect) ? null : rect);
        readout.textContent = size.w + ' × ' + size.h + ' px' + (isFull(rect) ? ' (no crop)' : '');
      }
      resetBtn.disabled = isFull(rect);
    }

    function layout() {
      if (!natW || !natH) return;
      var availW = Math.max(200, Math.min(820, window.innerWidth - 120));
      var availH = Math.max(160, Math.min(560, window.innerHeight - 240));
      var scale = Math.min(availW / natW, availH / natH);
      dispW = Math.max(40, Math.round(natW * scale));
      dispH = Math.max(40, Math.round(natH * scale));
      frame.style.width = dispW + 'px';
      frame.style.height = dispH + 'px';
      render();
    }

    img.onload = function() {
      natW = img.naturalWidth;
      natH = img.naturalHeight;
      layout();
    };
    img.onerror = function() {
      close(false);
      if (typeof KanvazUI !== 'undefined') KanvazUI.toast('Could not load this picture to crop it', 'error');
    };
    img.src = card.dataUrl;

    /* ── Dragging ── */
    var drag = null;

    function fractionOf(ev) {
      var r = frame.getBoundingClientRect();
      return {
        x: r.width ? Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) : 0,
        y: r.height ? Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)) : 0
      };
    }

    frame.addEventListener('pointerdown', function(ev) {
      if (ev.button !== 0 || !dispW) return;
      ev.preventDefault();
      var p = fractionOf(ev);
      var h = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-h') : null;
      var inside = p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
      if (h) drag = { mode: h, p0: p, start: { x: rect.x, y: rect.y, w: rect.w, h: rect.h } };
      else if (inside && !isFull(rect)) drag = { mode: 'move', p0: p, start: { x: rect.x, y: rect.y, w: rect.w, h: rect.h } };
      else drag = { mode: 'new', p0: p, start: null };
      try { frame.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events have no active pointer */ }
      frame.classList.add('crop-dragging');
    });

    frame.addEventListener('pointermove', function(ev) {
      if (!drag) return;
      var p = fractionOf(ev);
      if (drag.mode === 'new') {
        var r = KanvazCropUtils.rectFromPoints(drag.p0.x, drag.p0.y, p.x, p.y);
        if (r.w >= KanvazCropUtils.MIN_FRACTION && r.h >= KanvazCropUtils.MIN_FRACTION) rect = r;
      } else {
        rect = KanvazCropUtils.dragRect(drag.start, drag.mode, p.x - drag.p0.x, p.y - drag.p0.y);
      }
      render();
    });

    function endDrag() {
      drag = null;
      frame.classList.remove('crop-dragging');
    }
    frame.addEventListener('pointerup', endDrag);
    frame.addEventListener('pointercancel', endDrag);

    /* ── Finish ── */
    function close(apply) {
      if (!current) return;
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', layout);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      current = null;
      /* The dialog is modal, so hand keyboard focus back to the board. */
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) {
        document.activeElement.blur();
      }
      if (apply) {
        var changed = KanvazCards.setCrop(cardId, isFull(rect) ? null : rect);
        if (typeof KanvazUI !== 'undefined') {
          KanvazUI.toast(changed ? (isFull(rect) ? 'Crop removed' : 'Cropped') : 'No change');
        }
      }
    }

    function onKey(ev) {
      /* Modal: nothing below this dialog gets a key while it is open. */
      ev.stopPropagation();
      if (ev.key === 'Escape') { ev.preventDefault(); close(false); }
      else if (ev.key === 'Enter') {
        /* Enter on a focused button should press that button, not Apply. */
        var t = ev.target;
        if (t && t.tagName === 'BUTTON' && t !== applyBtn) return;
        ev.preventDefault();
        close(true);
      }
    }

    resetBtn.addEventListener('click', function() {
      rect = { x: 0, y: 0, w: 1, h: 1 };
      render();
    });
    cancelBtn.addEventListener('click', function() { close(false); });
    applyBtn.addEventListener('click', function() { close(true); });

    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', layout);
    current = { overlay: overlay, close: close, cardId: cardId };
    document.body.appendChild(overlay);
    render();
    applyBtn.focus();
  }

  function isOpen() { return !!current; }

  return {
    open: open,
    isOpen: isOpen,
    close: function(apply) { if (current) current.close(!!apply); }
  };

})();
