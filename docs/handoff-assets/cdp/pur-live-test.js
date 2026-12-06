/* PureRef import through the real app: unreadable layout, a lone picture, garbage, and a .pur pasted as a file. Run: CDP_PORT=9334 node run.js pur-live-test.js */
var fs = require('fs');
module.exports = async function(cdp) {
  var pass = 0, fail = 0, dir = 'C:/Users/Admin/AppData/Local/Temp/kzpur';
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();KanvazCards.clearAll();return 1})()");
  async function types() { return JSON.parse(await ev("JSON.stringify(Object.keys(KanvazCards.getAll()).map(function(k){return KanvazCards.getAll()[k].type}).sort())")); }
  async function reset() { await ev("KanvazCards.clearAll(); (function(){var o=document.getElementById('dialog-overlay');if(o)o.classList.remove('visible');var c=document.getElementById('toast-container');if(c)c.innerHTML='';})(); 1"); await cdp.sleep(200); }
  /* 1 unreadable layout: three separate pictures, the GIF stays a GIF */
  await reset();
  await ev("KanvazApp.handleDroppedFiles([{path:" + JSON.stringify(dir + '/odd-layout.pur') + ",name:'odd-layout.pur'}],{x:100,y:100}); 1"); await cdp.sleep(2500);
  var t1 = await types();
  check('an unreadable layout still gives three separate cards', t1.length === 3, JSON.stringify(t1));
  check('and the animated GIF is a GIF card, not a still picture', t1.indexOf('gif') !== -1, JSON.stringify(t1));
  var gifOk = await ev("(function(){var a=KanvazCards.getAll();var k=Object.keys(a).filter(function(x){return a[x].type==='gif'})[0];if(!k)return false;var im=document.querySelector('#'+k+' img');return !!im&&im.naturalWidth>0&&im.complete})()");
  check('the GIF decodes', gifOk === true);
  check('Kanvaz says the layout could not be read', await ev("/layout/i.test(document.getElementById('toast-container').textContent)"));
  /* 2 a lone picture: imported, and a report is offered */
  await reset();
  await ev("KanvazApp.handleDroppedFiles([{path:" + JSON.stringify(dir + '/one-picture.pur') + ",name:'one-picture.pur'}],{x:100,y:100}); 1"); await cdp.sleep(2000);
  check('a lone picture is imported', (await types()).length === 1);
  check('and a window offers the file report', await ev("document.getElementById('dialog-overlay').classList.contains('visible') && /Copy file report/.test(document.getElementById('dialog-btns').textContent)"));
  await ev("KanvazUI.closeDialog()");
  /* 3 garbage: nothing added, a plain window with the report button, no crash */
  await reset();
  await ev("KanvazApp.handleDroppedFiles([{path:" + JSON.stringify(dir + '/garbage.pur') + ",name:'garbage.pur'}],{x:100,y:100}); 1"); await cdp.sleep(2000);
  check('a file with no pictures adds nothing', (await types()).length === 0);
  check('and says so in plain words with a report button', await ev("document.getElementById('dialog-overlay').classList.contains('visible') && /could not be imported/.test(document.getElementById('dialog-title').textContent) && /Copy file report/.test(document.getElementById('dialog-btns').textContent)"));
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/s-pur-fail.png');
  await ev("KanvazUI.closeDialog()");
  /* 4 a .pur pasted as a file from the clipboard */
  await reset();
  var b64 = fs.readFileSync(dir + '/odd-layout.pur').toString('base64');
  await ev("(async function(){var bin=atob('" + b64 + "');var u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);var dt=new DataTransfer();dt.items.add(new File([u],'copied.pur',{type:'application/octet-stream'}));document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));return 1})()");
  await cdp.sleep(3000);
  var t4 = await types();
  check('a .pur pasted as a file is imported too (three cards)', t4.length === 3, JSON.stringify(t4));
  /* 5 a bigger board does not freeze the window */
  await reset();
  var big = Buffer.concat([Buffer.alloc(400, 0xAB)]); 
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
