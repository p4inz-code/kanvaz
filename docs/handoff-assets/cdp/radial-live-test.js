/* Live check of the radial menu with real mouse events. Run: CDP_PORT=9334 node run.js radial-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  async function mouse(t, x, y, b, bs) { await cdp.send('Input.dispatchMouseEvent', { type: t, x: x, y: y, button: b || 'none', buttons: bs || 0, clickCount: 1 }); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazUI_Extended.updateSettings({contextStyle:'radial',radialDesign:'pie',radialSize:100,radialWheels:null,taskWidget:{show:false}}); KanvazCanvas.zoomReset(); document.querySelectorAll('.task-widget').forEach(function(e){e.remove()}); 1");
  await cdp.sleep(500);
  /* empty board: Board wheel, slot 1 (straight up) is New note */
  var n0 = await ev("Object.keys(KanvazCards.getAll()).length");
  await mouse('mouseMoved', 800, 500); await mouse('mousePressed', 800, 500, 'right', 2);
  await cdp.sleep(200);
  check('right button opens the wheel', (await ev("KanvazRadial.isOpen()")) === true);
  check('the wheel is drawn', (await ev("document.querySelectorAll('#radial-menu [data-k]').length")) === 8);
  await mouse('mouseMoved', 800, 430, 'right', 2); await cdp.sleep(120);
  check('pointing at a slot names it in the hub', /New note/.test(await ev("document.getElementById('rm-hubt').textContent")), await ev("document.getElementById('rm-hubt').textContent"));
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/radial-pie.png');
  await mouse('mouseReleased', 800, 430, 'right', 0); await cdp.sleep(300);
  check('letting go picks it (a note appears)', (await ev("Object.keys(KanvazCards.getAll()).length")) === n0 + 1);
  check('the wheel closes after a pick', (await ev("KanvazRadial.isOpen()")) === false);
  check('the old list menu did not open as well', (await ev("(function(){var m=document.getElementById('context-menu');return !m||getComputedStyle(m).display==='none'||m.hidden})()")) === true);
  /* a slow right-click (held for over a second) must not bring the old list menu up afterwards */
  await ev("KanvazCards.clearAll(); 1"); await cdp.sleep(200);
  await mouse('mouseMoved', 800, 500); await mouse('mousePressed', 800, 500, 'right', 2);
  await cdp.sleep(1300);
  await mouse('mouseMoved', 800, 430, 'right', 2); await cdp.sleep(200);
  await mouse('mouseReleased', 800, 430, 'right', 0); await cdp.sleep(500);
  check('after a slow right-click and pick, the old list menu stays closed', (await ev("(function(){var m=document.getElementById('context-menu');return !m||getComputedStyle(m).display==='none'})()")) === true);
  /* tap: release in the hub keeps it open, then click picks */
  await ev("document.activeElement && document.activeElement.blur && document.activeElement.blur()");
  await cdp.key('Escape','Escape'); await cdp.sleep(100);
  await mouse('mouseMoved', 900, 520); await mouse('mousePressed', 900, 520, 'right', 2); await mouse('mouseReleased', 900, 520, 'right', 0); await cdp.sleep(200);
  check('a tap keeps the wheel open', (await ev("KanvazRadial.isOpen()")) === true);
  await mouse('mouseMoved', 900, 560); await cdp.sleep(100);
  await mouse('mousePressed', 900, 590, 'left', 1); await mouse('mouseReleased', 900, 590, 'left', 0); await cdp.sleep(200);
  check('clicking a slot picks it and closes', (await ev("KanvazRadial.isOpen()")) === false);
  /* Escape closes */
  await mouse('mouseMoved', 700, 400); await mouse('mousePressed', 700, 400, 'right', 2); await mouse('mouseReleased', 700, 400, 'right', 0); await cdp.sleep(150);
  await cdp.key('Escape', 'Escape'); await cdp.sleep(150);
  check('Escape closes the wheel', (await ev("KanvazRadial.isOpen()")) === false);
  /* on a card: Picture wheel for an image, duplicate is slot 1 */
  var id = await ev("(async function(){var cv=document.createElement('canvas');cv.width=300;cv.height=200;var g=cv.getContext('2d');g.fillStyle='#39c';g.fillRect(0,0,300,200);KanvazCards.createFromDataUrl(cv.toDataURL('image/png'),'t.png',{x:300,y:260});for(var w=0;w<40;w++){await new Promise(function(r){setTimeout(r,250)});var all0=KanvazCards.getAll();if(Object.keys(all0).some(function(i){return all0[i].type==='image'&&document.getElementById(i)}))break}var all=KanvazCards.getAll();var k=Object.keys(all).filter(function(i){return all[i].type==='image'});k=k.filter(function(i){return document.getElementById(i)});return k[k.length-1]||''})()");
  console.log('image id:', JSON.stringify(id), 'dom:', await ev("!!document.getElementById('" + id + "')"), 'ids:', await ev("JSON.stringify([].map.call(document.querySelectorAll('.card'),function(c){return c.id}))"));
  var r = null;
  for (var tries = 0; tries < 20 && !r; tries++) { await cdp.sleep(250); r = JSON.parse(await ev("(function(){var e=document.getElementById('" + id + "');if(!e)return 'null';var b=e.getBoundingClientRect();return JSON.stringify({x:b.left+b.width/2,y:b.top+b.height/2})})()")); }
  check('the picture card stays in the page', !!r);
  var cnt = await ev("Object.keys(KanvazCards.getAll()).length");
  await mouse('mouseMoved', r.x, r.y); await mouse('mousePressed', r.x, r.y, 'right', 2); await cdp.sleep(200);
  check('on a picture the Picture wheel opens', (await ev("KanvazRadial.isOpen()")) === true);
  check('the card under the pointer is selected', (await ev("KanvazCards.getSelectedIds().indexOf('" + id + "')")) !== -1);
  await mouse('mouseMoved', r.x, r.y - 80, 'right', 2); await cdp.sleep(100);
  var hub = await ev("document.getElementById('rm-hubt').textContent");
  check('slot 1 of the picture wheel is Duplicate', /Duplicate/.test(hub), hub);
  await mouse('mouseReleased', r.x, r.y - 80, 'right', 0); await cdp.sleep(400);
  check('duplicate ran', (await ev("Object.keys(KanvazCards.getAll()).length")) === cnt + 1);
  /* every design draws */
  var designs = ['pie', 'rings', 'dial', 'card'];
  for (var i = 0; i < designs.length; i++) {
    await ev("KanvazUI_Extended.updateSettings({radialDesign:'" + designs[i] + "'})"); await cdp.sleep(120);
    await mouse('mouseMoved', 900, 480); await mouse('mousePressed', 900, 480, 'right', 2); await cdp.sleep(150);
    var drawn = await ev("JSON.stringify({s:document.querySelectorAll('#radial-menu [data-k]').length,o:document.querySelectorAll('#radial-menu [data-o]').length,visible:getComputedStyle(document.getElementById('radial-menu')).display})");
    drawn = JSON.parse(drawn);
    check(designs[i] + ' draws eight slots', drawn.s === 8 && drawn.visible === 'block', JSON.stringify(drawn));
    if (designs[i] === 'rings') check('two rings draws the outer ring too', drawn.o === 8);
    await cdp.shot('C:/Users/Admin/AppData/Local/Temp/radial-' + designs[i] + '.png');
    await mouse('mouseReleased', 900, 480, 'right', 0); await cdp.key('Escape', 'Escape'); await cdp.sleep(120);
  }
  await ev("KanvazUI_Extended.updateSettings({radialDesign:'pie'})");
  /* edges: the wheel stays on screen */
  await mouse('mouseMoved', 90, 70); await mouse('mousePressed', 90, 70, 'right', 2); await cdp.sleep(150);
  var box = JSON.parse(await ev("(function(){var g=document.querySelector('#radial-menu .rm-plate').getBoundingClientRect();return JSON.stringify({l:g.left,t:g.top,r:g.right,b:g.bottom,w:innerWidth,h:innerHeight})})()"));
  check('opened in the top-left corner it stays on screen', box.l >= 0 && box.t >= 0 && box.r <= box.w && box.b <= box.h, JSON.stringify(box));
  await mouse('mouseReleased', 90, 70, 'right', 0); await cdp.key('Escape', 'Escape');
  /* Shift opens the plain list, list setting turns the wheel off */
  await ev("KanvazUI_Extended.updateSettings({contextStyle:'list'})"); await cdp.sleep(120);
  await mouse('mouseMoved', 900, 480); await mouse('mousePressed', 900, 480, 'right', 2); await mouse('mouseReleased', 900, 480, 'right', 0); await cdp.sleep(200);
  check('with the list setting the wheel does not open', (await ev("KanvazRadial.isOpen()")) === false);
  await ev("KanvazUI_Extended.updateSettings({contextStyle:'radial'})");
  /* the editor in Settings */
  await ev("KanvazSettingsWindow.close();KanvazSettingsWindow.open('menu')"); await cdp.sleep(500);
  check('the wheel editor is in Settings', (await ev("document.querySelectorAll('.rme-w').length")) === 8);
  await ev("document.querySelector('[data-cmd=\"delete\"]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0,clientX:10,clientY:10}))");
  await ev("document.querySelector('.rme-wheel').scrollIntoView({block:'center'})"); await cdp.sleep(300);
  console.log('slots now:', await ev("document.querySelectorAll('.rme-w').length+' '+!!document.querySelector('.rme-w[data-slot=\"3\"]')"));
  var rr = JSON.parse(await ev("(function(){var s=document.querySelector('.rme-w[data-slot=\"3\"]').getBoundingClientRect();return JSON.stringify({x:s.left+s.width/2,y:s.top+s.height/2})})()"));
  await mouse('mouseMoved', rr.x - 40, rr.y - 40, 'left', 1);
  await ev("document.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:200,clientY:200}))");
  await ev("document.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:" + rr.x + ",clientY:" + rr.y + "}))");
  await ev("document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:" + rr.x + ",clientY:" + rr.y + "}))");
  await cdp.sleep(300);
  var wh = JSON.parse(await ev("JSON.stringify(KanvazRadial.wheels().Picture.Actions)"));
  check('dragging a command onto a slot changes it', wh[3] === 'delete', JSON.stringify(wh));
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/radial-editor.png');
  await ev("KanvazUI_Extended.updateSettings({radialWheels:null})");
  console.log((fail ? 'FAIL' : 'PASS') + ': ' + pass + ' passed, ' + fail + ' failed');
};
