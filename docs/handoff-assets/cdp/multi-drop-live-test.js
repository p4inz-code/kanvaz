/* Many files at once: a real drag and drop of 60 pictures, and a paste of 60 pictures. Every one must become a card. */
module.exports = async function(cdp) {
  var fs = require('fs'), os = require('os'), path = require('path');
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazCanvas.zoomReset(); 1");
  /* 60 real PNG files, each a little different */
  var b64 = await ev("(function(){var out=[];for(var i=0;i<60;i++){var c=document.createElement('canvas');c.width=64;c.height=48;var g=c.getContext('2d');g.fillStyle='hsl('+(i*6)+',70%,50%)';g.fillRect(0,0,64,48);g.fillStyle='#fff';g.fillText(String(i),8,20);out.push(c.toDataURL('image/png').split(',')[1])}return out})()");
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kzdrop-')), files = [];
  for (var i = 0; i < b64.length; i++) { var f = path.join(dir, 'pic' + (i < 10 ? '0' : '') + i + '.png'); fs.writeFileSync(f, Buffer.from(b64[i], 'base64')); files.push(f); }
  async function drop(list) {
    var data = { items: [], files: list, dragOperationsMask: 1 };
    await cdp.send('Input.dispatchDragEvent', { type: 'dragEnter', x: 500, y: 400, data: data });
    await cdp.send('Input.dispatchDragEvent', { type: 'dragOver', x: 500, y: 400, data: data });
    await cdp.send('Input.dispatchDragEvent', { type: 'drop', x: 500, y: 400, data: data });
  }
  async function count() { return ev("KanvazCards.serialise().filter(function(c){return c.type==='image'}).length"); }
  await drop(files);
  for (var t = 0; t < 60 && (await count()) < 60; t++) await cdp.sleep(500);
  check('dragging 60 pictures in makes 60 cards', (await count()) === 60, await count());
  var spots = await ev("(function(){var s={};KanvazCards.serialise().forEach(function(c){s[c.x+','+c.y]=1});return Object.keys(s).length})()");
  check('and no two sit on the same spot', spots === 60, spots);

  await ev("KanvazCards.clearAll(); 1"); await cdp.sleep(500);
  await ev("(function(b){var dt=new DataTransfer();for(var i=0;i<b.length;i++){var s=atob(b[i]),a=new Uint8Array(s.length);for(var k=0;k<s.length;k++)a[k]=s.charCodeAt(k);dt.items.add(new File([a],'p'+i+'.png',{type:'image/png'}))}document.body.focus();document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));return dt.items.length})(" + JSON.stringify(b64) + ")");
  for (var u = 0; u < 60 && (await count()) < 60; u++) await cdp.sleep(500);
  check('pasting 60 pictures makes 60 cards', (await count()) === 60, await count());
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log('pass', pass, 'fail', fail);
};
