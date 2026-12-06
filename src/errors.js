/* errors.js — global error boundary. Load first. */

var KanvazErrors = (function() {

  var ERROR_CODES = {
    FILE_TOO_LARGE:    'E001',
    FILE_TYPE_INVALID: 'E002',
    FILE_NOT_FOUND:    'E003',
    CANVAS_INIT_FAIL:  'E004',
    SAVE_FAIL:         'E005',
    LOAD_FAIL:         'E006',
    MEDIA_LOAD_FAIL:   'E007',
    IPC_FAIL:          'E008',
    BOARD_INIT_FAIL:   'E009',
    ANNOTATE_FAIL:     'E010',
    CRASH_RECOVERY:    'E011',
    DISK_FULL:         'E012',
    FILE_LOCKED:       'E013',
    FILE_CORRUPT:      'E014',
    PERMISSION_DENIED: 'E015',
    UNKNOWN:           'E999'
  };

  /* Each entry: message (what happened) + action (what to do). Written to be calm: say what is true first, then
     the fix, in plain words. No blame, no capitals, no arrows, no dashes, and no menu name that does not exist.
     The code is for helpers and goes at the end of a toast, never in the title. test/errors-copy-test.js checks this. */
  var ERROR_INFO = {
    'E001': { msg: 'This file is a bit too big to open.',          action: 'Try a smaller copy, or split the work into two boards.' },
    'E002': { msg: 'Kanvaz cannot open this kind of file yet.',    action: 'It opens pictures, GIFs, video, audio, 3D models, PDFs and .kanvaz boards.' },
    'E003': { msg: 'We cannot find this file.',                    action: 'It may have been moved or renamed. You can point Kanvaz to it again.' },
    'E004': { msg: 'The board did not start this time.',           action: 'Your boards are safe. Restarting Kanvaz usually fixes it.' },
    'E005': { msg: 'Your board is not saved yet.',                 action: 'Your work is still open. Try again, or use Save As to keep a copy somewhere else.' },
    'E006': { msg: 'This board did not open.',                     action: 'It may be damaged. Look for a .kanvaz.tmp backup in the same folder.' },
    'E007': { msg: 'This picture or video will not load.',         action: 'Try another copy. MP4 (H.264) and WebM play best.' },
    'E008': { msg: 'Kanvaz needs a quick restart.',                action: 'Your boards are safe. If it keeps happening, reinstall Kanvaz.' },
    'E009': { msg: 'The boards did not start this time.',          action: 'Your boards are safe. Restarting Kanvaz usually fixes it.' },
    'E010': { msg: 'Drawing mode paused.',                         action: 'Press Esc, then try drawing again.' },
    'E011': { msg: 'Welcome back. Your work was restored.',        action: 'Kanvaz closed unexpectedly. Press Ctrl+S to keep it.' },
    'E012': { msg: 'There is no room left on the disk.',           action: 'Free some space, then save again. Your work is still open.' },
    'E013': { msg: 'Another program is using this file.',          action: 'Close it there, then try again.' },
    'E014': { msg: 'This board file looks damaged.',               action: 'A .kanvaz.tmp backup may be in the same folder. Your other boards are fine.' },
    'E015': { msg: 'Kanvaz cannot save in this folder.',           action: 'Choose another folder, or run Kanvaz as administrator.' },
    'E999': { msg: 'Something unexpected happened.',               action: 'Your boards are safe. Restart Kanvaz, and if it repeats, copy the debug info from Help and send it to us.' }
  };

  /* Exceptional-level debugging: every handled error (not just the ones
     the user happens to catch a toast for before it dismisses) gets
     recorded here, capped to the most recent 25 — cheap, session-only,
     never written to disk. Folded into exportDebugInfo()'s "Export
     debug info" copy (ui.js) so a bug report the user sends me carries
     the actual error history instead of relying on catching one toast
     in time. */
  var MAX_LOG = 25;
  var recentErrors = [];

  function recordError(code, msg, action, detail) {
    var detailStr = (detail && detail.message) ? detail.message : (detail ? String(detail) : '');
    recentErrors.push({ time: new Date().toISOString(), code: code, message: msg, action: action, detail: detailStr });
    if (recentErrors.length > MAX_LOG) recentErrors.shift();
  }

  function getRecentErrors() {
    return recentErrors.slice();
  }

  function getCode(key) {
    return ERROR_CODES[key] || ERROR_CODES.UNKNOWN;
  }

  function getMessage(code) {
    var info = ERROR_INFO[code] || ERROR_INFO['E999'];
    return info.msg;
  }

  function getAction(code) {
    var info = ERROR_INFO[code] || ERROR_INFO['E999'];
    return info.action;
  }

  /* Detect specific OS-level errors and map to a Kanvaz error code */
  function classifyError(err) {
    if (!err) return 'UNKNOWN';
    var msg = (err.message || String(err)).toLowerCase();
    var code = err.code || '';
    if (code === 'ENOSPC' || msg.indexOf('no space') !== -1) return 'DISK_FULL';
    if (code === 'EACCES' || code === 'EPERM' || msg.indexOf('permission') !== -1) return 'PERMISSION_DENIED';
    if (code === 'EBUSY' || msg.indexOf('locked') !== -1) return 'FILE_LOCKED';
    if (code === 'ENOENT' || msg.indexOf('not found') !== -1 || msg.indexOf('no such file') !== -1) return 'FILE_NOT_FOUND';
    if (msg.indexOf('unexpected token') !== -1 || msg.indexOf('json') !== -1) return 'FILE_CORRUPT';
    return null;
  }

  function handle(key, detail, silent) {
    /* Auto-classify OS errors if key is generic */
    if (key === 'UNKNOWN' || key === 'SAVE_FAIL' || key === 'LOAD_FAIL') {
      var autoKey = classifyError(detail);
      if (autoKey) key = autoKey;
    }

    var code = getCode(key);
    var msg = getMessage(code);
    var action = getAction(code);
    /* Recorded even when silent:true — a silent error is still an
       error a bug report benefits from showing, it just didn't
       interrupt the user with a toast at the time. */
    recordError(code, msg, action, detail);

    if (!silent) {
      /* Debuggability fix: the toast used to show ONLY the generic
         catalog text ("E999: An unexpected error occurred...") with the
         actual failure detail going to console.error only — invisible
         to a user who reports a bug via a screenshot of the toast, not
         devtools. A user hitting a real, specific error (a bad .pur
         file, a locked file, whatever) had no way to tell us anything
         more useful than "it said E999." Now appends a short excerpt of
         the real detail (JS error message, or the string itself) right
         in the toast — still capped short so it doesn't turn into a
         wall of stack trace text over the board. */
      var toastMsg = msg + ' ' + action + ' (' + code + ')';
      var detailStr = (detail && detail.message) ? detail.message : (detail ? String(detail) : '');
      if (detailStr && detailStr !== 'unknown') {
        toastMsg += ' Details: ' + (detailStr.length > 160 ? detailStr.slice(0, 160) + '...' : detailStr);
      }
      if (typeof KanvazUI !== 'undefined' && KanvazUI.toast) {
        KanvazUI.toast(toastMsg, 'error');
      }
      console.error('[Kanvaz ' + code + '] ' + msg + ' | ' + action, detail || '');
    }
    return { code: code, message: msg, action: action, detail: detail };
  }

  function init() {
    /* Audit fix: these two handlers used to build their own toast text
       by hand from the raw JS error message + file:line, instead of
       calling handle('UNKNOWN', ...) like every other failure path in
       the app — which produces the polished "E999: An unexpected error
       occurred... [action]" message this module's own catalog already
       defines for exactly this case. That inconsistency matters more
       now than it used to: since a plugin's entry script runs in the
       same page context as the rest of the app (see plugin-api.js), a
       plugin's own uncaught top-level error is a real, live path into
       window.onerror — and users were seeing raw technical stack text
       here instead of the same guidance every other error in Kanvaz
       gives them. */
    window.onerror = function(message, source, lineno, colno, error) {
      console.error('[Kanvaz Uncaught]', message, 'at', source + ':' + lineno);
      var detail = String(message || 'unknown');
      if (source) {
        var file = source.split(/[\\/]/).pop();
        detail += ' (' + file + ':' + lineno + ')';
      }
      handle('UNKNOWN', detail);
      return true;
    };

    window.onunhandledrejection = function(event) {
      var reason = event.reason;
      var detail = (reason && reason.message) ? reason.message : String(reason || 'promise rejected');
      console.error('[Kanvaz Unhandled Promise]', detail, reason);
      handle('UNKNOWN', detail);
    };
  }

  return {
    init: init,
    info: ERROR_INFO,
    handle: handle,
    classify: classifyError,
    codes: ERROR_CODES,
    getRecentErrors: getRecentErrors
  };

})();
