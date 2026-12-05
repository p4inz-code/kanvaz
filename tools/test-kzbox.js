/* Opens Kanvaz's own message box in real Electron and checks that each button, Escape and closing the window
   resolve with the right index. Run: node_modules/electron/dist/electron.exe tools/test-kzbox.js */
var electron = require('electron');
var path = require('path');
var BrowserWindow = electron.BrowserWindow;
var kzBox = require(path.join(__dirname, '..', 'src', 'kz-box.js'))(BrowserWindow);
var results = [];
function click(win, js) { return win.webContents.executeJavaScript(js); }
function wait(ms) { return new Promise(function(r) { setTimeout(r, ms); }); }
electron.app.on('window-all-closed', function() {});
electron.app.whenReady().then(function() {
  var run = function(opts, action) {
    var p = kzBox(null, opts);
    return wait(900).then(function() {
      var w = BrowserWindow.getAllWindows().filter(function(x) { return x.getTitle().indexOf('kz:') === -1; }).slice(-1)[0];
      return action(w);
    }).then(function() { return p; });
  };
  run({ title: 'T', message: 'M', detail: 'D', buttons: ['Cancel', 'Approve'], defaultId: 0, cancelId: 0 }, function(w) { return click(w, 'document.querySelectorAll("button")[1].click()'); })
    .then(function(i) { results.push(['second button', i === 1]); return run({ title: 'T', message: 'M', buttons: ['A', 'B'], defaultId: 1, cancelId: 0 }, function(w) { return click(w, 'document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))'); }); })
    .then(function(i) { results.push(['Escape gives cancelId', i === 0]); return run({ title: 'T', message: 'M', buttons: ['A', 'B'], defaultId: 1, cancelId: 0 }, function(w) { w.close(); return Promise.resolve(); }); })
    .then(function(i) { results.push(['closing the window gives cancelId', i === 0]); })
    .then(function() {
      var bad = results.filter(function(r) { return !r[1]; });
      var out = results.map(function(r) { return (r[1] ? 'PASS ' : 'FAIL ') + r[0]; }).join(String.fromCharCode(10));
      console.log(out);
      if (process.env.KZBOX_OUT) require('fs').writeFileSync(process.env.KZBOX_OUT, out);
      electron.app.exit(bad.length ? 1 : 0);
    });
});
