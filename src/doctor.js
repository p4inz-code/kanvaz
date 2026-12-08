/* doctor.js — the Kanvaz Doctor window.

   Draws what doctor-engine.js (in the main process) returns: one row per check with a plain
   status, a button for the repairs the engine offers, and a report the person can copy or open
   as a prefilled GitHub issue. It reads freely and changes nothing until a repair button is
   pressed. Nothing is sent anywhere by this window.

   Found from the Command Palette ("Kanvaz Doctor"), Settings, Advanced, the Help menu and the
   Home Screen. */

var KanvazDoctor = (function() {

  var overlay = null;

  var STATUS = {
    ok:   { label: 'OK',      color: 'var(--color-success, #4ade80)' },
    warn: { label: 'Check',   color: 'var(--color-warning, #fbbf24)' },
    fail: { label: 'Problem', color: 'var(--color-danger, #f87171)' },
    skip: { label: 'Skipped', color: 'var(--color-text-3)' }
  };

  var FIX_LABELS = {
    cleanRecovery: 'Clean up',
    resetSettings: 'Reset settings'
  };

  function close() {
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    document.removeEventListener('keydown', onKey, true);
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
  }

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text != null) n.textContent = text;
    return n;
  }

  function button(label, primary) {
    var b = el('button', 'padding:7px 14px;border-radius:6px;font-family:var(--font-ui);font-size:12px;cursor:pointer;' +
      (primary
        ? 'background:var(--color-accent-bg);border:1px solid var(--color-accent);color:var(--color-accent);'
        : 'background:var(--color-surface-2);border:1px solid var(--color-border-2);color:var(--color-text-2);'), label);
    return b;
  }

  function open() {
    if (overlay) { close(); return; }
    if (typeof KanvazBridge === 'undefined' || !KanvazBridge.doctorRun) {
      if (typeof KanvazUI !== 'undefined') KanvazUI.toast('The Doctor is part of the desktop app', 'error');
      return;
    }

    overlay = el('div', 'position:fixed;inset:0;background:var(--color-overlay);z-index:99999;display:flex;align-items:center;justify-content:center;');
    overlay.id = 'doctor-overlay';
    var box = el('div', 'background:var(--color-surface);border:1px solid var(--color-border-2);border-radius:0 8px 8px 8px;padding:24px 28px;width:min(620px,92vw);max-height:84vh;overflow-y:auto;box-shadow:0 16px 48px var(--color-shadow);');

    box.appendChild(el('div', 'font-size:16px;font-weight:600;color:var(--color-text);', 'Kanvaz Doctor'));
    box.appendChild(el('div', 'font-size:12px;color:var(--color-text-3);margin:4px 0 16px;line-height:1.5;',
      'Checks this install. Nothing changes unless you press a button, and nothing is sent anywhere.'));

    var list = el('div', 'border-top:1px solid var(--color-border);');
    box.appendChild(list);
    var summaryEl = el('div', 'font-size:12px;color:var(--color-text-2);margin:14px 0 0;');
    box.appendChild(summaryEl);
    var note = el('div', 'font-size:12px;color:var(--color-text-2);margin-top:8px;min-height:16px;');
    box.appendChild(note);

    var actions = el('div', 'display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;align-items:center;');
    var runBtn = button('Run checks again', true);
    var copyBtn = button('Copy report');
    var issueBtn = button('Report on GitHub');
    var closeBtn = button('Close');
    closeBtn.style.marginLeft = 'auto';
    actions.appendChild(runBtn);
    actions.appendChild(copyBtn);
    actions.appendChild(issueBtn);
    actions.appendChild(closeBtn);
    box.appendChild(actions);

    var last = null;

    function paint(data) {
      last = data;
      list.innerHTML = '';
      for (var i = 0; i < data.results.length; i++) {
        (function(r) {
          var row = el('div', 'display:flex;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px solid var(--color-border);');
          var st = STATUS[r.status] || STATUS.skip;
          row.appendChild(el('span', 'flex-shrink:0;width:64px;font-size:11px;font-weight:600;color:' + st.color + ';padding-top:2px;', st.label));
          var text = el('div', 'flex:1;min-width:0;');
          text.appendChild(el('div', 'font-size:13px;color:var(--color-text);', r.title));
          if (r.detail) { var dEl = el('div', 'font-size:12px;color:var(--color-text-3);margin-top:2px;line-height:1.4;', r.detail); dEl.className = 'selectable'; text.appendChild(dEl); }
          row.appendChild(text);
          if (r.fix && FIX_LABELS[r.fix]) {
            var fixBtn = button(FIX_LABELS[r.fix]);
            fixBtn.onclick = function() { applyFix(r.fix, fixBtn); };
            row.appendChild(fixBtn);
          }
          list.appendChild(row);
        })(data.results[i]);
      }
      var s = data.summary || {};
      summaryEl.textContent = (s.ok || 0) + ' passed, ' + (s.warn || 0) + ' to check, ' + (s.fail || 0) + ' problem' + ((s.fail || 0) === 1 ? '' : 's') + (s.skip ? ', ' + s.skip + ' skipped' : '');
    }

    function run() {
      runBtn.disabled = true;
      runBtn.textContent = 'Checking';
      KanvazBridge.doctorRun().then(function(data) {
        runBtn.disabled = false;
        runBtn.textContent = 'Run checks again';
        if (data && data.results) paint(data);
        else note.textContent = 'The checks could not run.';
      }).catch(function() {
        runBtn.disabled = false;
        runBtn.textContent = 'Run checks again';
        note.textContent = 'The checks could not run.';
      });
    }

    function applyFix(fix, btn) {
      btn.disabled = true;
      KanvazBridge.doctorRepair(fix).then(function(res) {
        if (res && res.ok) {
          if (fix === 'cleanRecovery') note.textContent = 'Removed ' + (res.removed ? res.removed.length : 0) + ' old temp file(s), freed ' + Math.round((res.freedBytes || 0) / 1024) + ' KB. Your autosave was not touched.';
          else note.textContent = (res.backup ? 'Settings were reset, and a copy was saved as ' + res.backup + '. ' : 'Settings were reset. ') + 'Restart Kanvaz to start with the defaults.';
        } else {
          note.textContent = 'That repair did not run' + (res && res.error ? ': ' + res.error : '.');
        }
        run();
      });
    }

    runBtn.onclick = run;
    closeBtn.onclick = close;
    copyBtn.onclick = function() {
      if (!last) return;
      var done = function() { note.textContent = 'The report was copied. It has no personal paths in it.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(last.report).then(done);
      else done();
    };
    issueBtn.onclick = function() {
      if (last && last.issueUrl) KanvazUI.confirmExternalLink(last.issueUrl);
    };
    overlay.onclick = function(e) { if (e.target === overlay) close(); };

    overlay.appendChild(box);
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey, true);
    run();
  }

  /* The ? button: a small menu instead of jumping straight to the shortcuts screen. The ? key
     still opens the shortcuts directly. */
  var menu = null;
  function closeMenu() {
    if (menu && menu.parentNode) menu.parentNode.removeChild(menu);
    menu = null;
    document.removeEventListener('mousedown', onMenuAway, true);
  }
  function onMenuAway(e) { if (menu && !menu.contains(e.target)) closeMenu(); }

  function helpMenu(anchor) {
    if (menu) { closeMenu(); return; }
    var items = [
      ['Keyboard shortcuts', function() { if (typeof KanvazUI !== 'undefined') KanvazUI.showShortcuts(); }],
      ['Kanvaz Doctor', function() { open(); }],
      ['Guide', function() { KanvazUI.confirmExternalLink('https://p4inz-code.github.io/kanvaz/guide/'); }],
      ['Report an issue', function() { KanvazUI.confirmExternalLink('https://github.com/p4inz-code/kanvaz/issues/new'); }],
      ['Discord', function() { KanvazUI.confirmExternalLink('https://discord.gg/8UKt8s5FbW'); }]
    ];
    var r = anchor.getBoundingClientRect();
    menu = el('div', 'position:fixed;top:' + Math.round(r.bottom + 6) + 'px;right:' + Math.max(8, Math.round(window.innerWidth - r.right)) + 'px;z-index:99998;min-width:200px;padding:6px;background:var(--color-surface);border:1px solid var(--color-border-2);border-radius:0 8px 8px 8px;box-shadow:0 12px 32px var(--color-shadow);');
    for (var i = 0; i < items.length; i++) {
      (function(item) {
        var b = el('button', 'display:block;width:100%;text-align:left;padding:8px 10px;background:none;border:none;border-radius:6px;color:var(--color-text-2);font-family:var(--font-ui);font-size:12px;cursor:pointer;', item[0]);
        b.onmouseenter = function() { b.style.background = 'var(--color-surface-2)'; };
        b.onmouseleave = function() { b.style.background = 'none'; };
        b.onclick = function() { closeMenu(); item[1](); };
        menu.appendChild(b);
      })(items[i]);
    }
    document.body.appendChild(menu);
    /* Keep the whole menu on screen. With the title bar removed the ? button sits at the foot of the side rail, so the menu
       opens upward there and lines up with the button's left edge instead of its right edge (issue 58). */
    var mw = menu.offsetWidth, mh = menu.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var left = r.right - mw, top = r.bottom + 6;
    if (left < 8) left = Math.min(r.left, vw - mw - 8);
    if (top + mh > vh - 8) top = r.top - mh - 6;
    menu.style.right = 'auto';
    menu.style.left = Math.max(8, Math.min(vw - mw - 8, Math.round(left))) + 'px';
    menu.style.top = Math.max(8, Math.min(vh - mh - 8, Math.round(top))) + 'px';
    document.addEventListener('mousedown', onMenuAway, true);
  }

  return { open: open, close: close, helpMenu: helpMenu };

})();
