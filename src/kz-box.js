/* kz-box.js — Kanvaz's own message box, split out of main.js so it can be tested on its own (tools/test-kzbox.js). */

module.exports = function(BrowserWindow) {
/* Kanvaz's own message box (rule 1 of P4INZ_RULES.md: nothing made by the operating system). A small frameless
   window drawn in our design. opts: { title, message, detail, buttons:[labels], defaultId, cancelId, danger }.
   Resolves to the index of the button pressed (cancelId when closed). The page is a data URL with no preload and
   no node access, and tells the main process which button was pressed through the window title. */
function kzEsc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function kzBox(parent, opts) {
  return new Promise(function(resolve) {
    var done = false;
    var Q = String.fromCharCode(39);
    var buttons = opts.buttons && opts.buttons.length ? opts.buttons : ['OK'];
    var defId = typeof opts.defaultId === 'number' ? opts.defaultId : buttons.length - 1;
    var cancelId = typeof opts.cancelId === 'number' ? opts.cancelId : 0;
    var btns = buttons.map(function(b, i) {
      return '<button data-i="' + i + '" class="' + (i === defId ? (opts.danger ? 'd' : 'p') : '') + '">' + kzEsc(b) + '</button>';
    }).join('');
    var html = '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src ' + Q + 'none' + Q + '; style-src ' + Q + 'unsafe-inline' + Q + '; script-src ' + Q + 'unsafe-inline' + Q + '">' +
      '<style>*{box-sizing:border-box;margin:0}html,body{height:100%;background:#13131a;color:#dcdce8;font:13px/1.5 "Segoe UI Variable","Segoe UI",system-ui,sans-serif;overflow:hidden}' +
      'body{border:1px solid #3a3a48;display:flex;flex-direction:column;padding:18px 20px 14px}' +
      'h1{font-size:14px;font-weight:600;margin-bottom:6px}p{color:#b6b6cc;white-space:pre-wrap}.dt{color:#8a8aac;font-size:12px;margin-top:8px;white-space:pre-wrap;overflow:auto;max-height:120px}' +
      '.ft{margin-top:auto;display:flex;gap:8px;justify-content:flex-end;padding-top:14px}' +
      'button{height:30px;padding:0 14px;background:#2a2a35;color:#dcdce8;border:1px solid #3a3a48;border-radius:6px;font:inherit;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.4)}button:hover{border-color:#8a8aac}button:active{transform:translateY(1px);box-shadow:none}' +
      'button.p{background:#9d7fff;color:#0e0e10;border-color:transparent;font-weight:600}button.d{background:#f0505a;color:#0e0e10;border-color:transparent;font-weight:600}button:focus-visible{outline:2px solid #9d7fff;outline-offset:1px}</style>' +
      '<h1>' + kzEsc(opts.title || 'Kanvaz') + '</h1><p>' + kzEsc(opts.message || '') + '</p>' + (opts.detail ? '<div class="dt">' + kzEsc(opts.detail) + '</div>' : '') +
      '<div class="ft">' + btns + '</div>' +
      '<script>var b=document.querySelectorAll("button");b[' + defId + ']&&b[' + defId + '].focus();document.addEventListener("click",function(e){var t=e.target.closest("button");if(t)document.title="kz:"+t.dataset.i});' +
      'document.addEventListener("keydown",function(e){if(e.key==="Escape")document.title="kz:' + cancelId + '"})<\/script>';
    var win = new BrowserWindow({
      width: 460, height: opts.detail ? 300 : 190, parent: parent || undefined, modal: !!parent, frame: false, resizable: false, minimizable: false, maximizable: false,
      show: false, backgroundColor: '#13131a', skipTaskbar: !!parent,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true }
    });
    function finish(i) { if (done) return; done = true; resolve(i); try { if (!win.isDestroyed()) win.destroy(); } catch (e) { /* gone */ } }
    win.once('ready-to-show', function() { win.show(); });
    win.webContents.on('page-title-updated', function(ev, t) { if (/^kz:\d+$/.test(t)) finish(parseInt(t.slice(3), 10)); });
    win.webContents.setWindowOpenHandler(function() { return { action: 'deny' }; });
    win.webContents.on('will-navigate', function(ev) { ev.preventDefault(); });
    win.on('closed', function() { finish(cancelId); });
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  });
}


  return kzBox;
};
