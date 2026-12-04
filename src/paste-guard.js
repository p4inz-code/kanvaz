/* paste-guard.js — stops a middle click from pasting on Linux (issue 40).

   On Linux the "selection clipboard" pastes when the middle mouse button is released.
   Kanvaz pans with the middle button, so every pan ended with a surprise paste of whatever
   text was last selected anywhere on the desktop. A real paste (Ctrl+V, Shift+Insert, or the
   Paste menu item) is not affected.

   The rule: a paste that arrives within a short time of a middle-button release, and that no
   paste key press came after, is the selection clipboard and is ignored. Pure logic, no DOM,
   so test/paste-guard-test.js can load this file directly. Dual export at the bottom. */

var KanvazPasteGuard = (function() {

  var WINDOW_MS = 500;

  function create(now) {
    var clock = typeof now === 'function' ? now : function() { return Date.now(); };
    var lastMiddle = 0;
    var lastPasteKey = 0;

    return {
      /* The middle button was released. */
      noteMiddleRelease: function() { lastMiddle = clock(); },
      /* Ctrl+V, Cmd+V or Shift+Insert was pressed. */
      notePasteKey: function() { lastPasteKey = clock(); },
      /* Should this paste event be ignored? */
      shouldIgnorePaste: function() {
        if (!lastMiddle) return false;
        if (clock() - lastMiddle > WINDOW_MS) return false;
        /* A paste key after the middle release means the person really pasted. */
        if (lastPasteKey >= lastMiddle) return false;
        return true;
      }
    };
  }

  /* Is this keydown a paste shortcut? */
  function isPasteKey(e) {
    if (!e) return false;
    var k = String(e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'v') return true;
    if (e.shiftKey && !e.ctrlKey && !e.metaKey && e.key === 'Insert') return true;
    return false;
  }

  return { create: create, isPasteKey: isPasteKey, WINDOW_MS: WINDOW_MS };

})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazPasteGuard;
