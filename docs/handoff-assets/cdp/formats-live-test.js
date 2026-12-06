/* Drops one file of every format through the real drop path and reports what Kanvaz made of it. Files come from Temp/kzfmt (made by python).
   Run: CDP_PORT=9334 node run.js formats-live-test.js */
var fs = require('fs');
module.exports = async function(cdp) {
  async function ev(c) { return cdp.eval(c); }
  var dir = 'C:/Users/Admin/AppData/Local/Temp/kzfmt';
  var files = fs.readdirSync(dir).sort();
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();KanvazCards.clearAll();return 1})()");
  var rows = [];
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    await ev("KanvazCards.clearAll(); window.__toasts=[]; (function(){var c=document.getElementById('toast-container');if(c)c.innerHTML='';})(); 1");
    await ev("KanvazApp.handleDroppedFiles([{path:" + JSON.stringify(dir + '/' + f) + ",name:" + JSON.stringify(f) + "}],{x:200,y:200}); 1");
    await cdp.sleep(1600);
    var r = await ev("(function(){var a=KanvazCards.getAll(),ids=Object.keys(a);var t=[].map.call(document.querySelectorAll('#toast-container .toast'),function(e){return e.textContent.trim().slice(0,90)});return JSON.stringify({n:ids.length,types:ids.map(function(k){return a[k].type+(a[k].modelFormat?':'+a[k].modelFormat:'')}),w:ids.map(function(k){return a[k].w+'x'+a[k].h}),toast:t})})()");
    rows.push(f.padEnd(8) + ' ' + r);
  }
  console.log(rows.join('\n'));
  return 'ok';
};
