/* 9.9.14: pan gestures over cards and draw tools, strokes scaling with zoom (#67), keyboard in dialogs, update restart waits for the save.
   Run on a fresh profile: CDP_PORT=9371 node run.js pan-scale-a11y-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y, button: 'none', buttons: 0 }, o || {})); }
  async function drag(x1, y1, x2, y2, o) {
    o = o || {};
    await m('mouseMoved', x1, y1, { modifiers: o.mod || 0 });
    await m('mousePressed', x1, y1, { button: 'left', buttons: 1, clickCount: 1, modifiers: o.mod || 0 });
    for (var i = 1; i <= 8; i++) await m('mouseMoved', x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8, { button: 'left', buttons: 1, modifiers: o.mod || 0 });
    await m('mouseReleased', x2, y2, { button: 'left', buttons: 0, clickCount: 1, modifiers: o.mod || 0 });
    await cdp.sleep(200);
  }
  function space(type) { return cdp.send('Input.dispatchKeyEvent', { type: type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }); }
  async function tab(shift) { await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); await cdp.sleep(150); }
  async function view() { return JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())")); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(300);

  /* ---- Space, Hand and Alt pan over a card ---- */
  var id = await ev("KanvazCards.createNote(300,250).id"); await cdp.sleep(300);
  async function centre() { return JSON.parse(await ev("(function(){var r=document.getElementById('" + id + "').getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2,l:r.left,t:r.top,r:r.right,b:r.bottom})})()")); }
  async function cardAt() { return await ev("(function(){var c=KanvazCards.getAll()['" + id + "'];return c.x+','+c.y})()"); }
  async function panCase(label, x, y, setup, teardown, mod) {
    await ev("document.activeElement&&document.activeElement.blur(); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(150);
    var v0 = await view(); if (setup) await setup();
    await drag(x, y, x + 90, y + 50, { mod: mod || 0 });
    if (teardown) await teardown();
    var v1 = await view(), at = await cardAt();
    check(label, Math.abs(v1.tx - v0.tx) > 40 && at === '300,250', 'tx ' + v0.tx + '->' + v1.tx + ' card ' + at);
  }
  var c = await centre();
  var sd = function() { return space('keyDown'); }, su = function() { return space('keyUp'); };
  await panCase('Space+drag over a card pans and leaves the card', c.x, c.y, sd, su);
  await panCase('Space+drag on a resize corner pans', c.r - 3, c.b - 3, sd, su);
  await panCase('Alt+drag over a card still pans', c.x, c.y, null, null, 1);
  await panCase('Hand tool drag over a card pans', c.x, c.y, function() { return ev("KanvazCanvas.setHandTool(true); 1"); }, function() { return ev("KanvazCanvas.setHandTool(false); 1"); });
  await ev("KanvazScratchBoard.setTool('pen'); 1"); await cdp.sleep(200);
  await panCase('Space+drag with the pen armed pans', 900, 500, sd, su);
  check('and draws nothing', (await ev("KanvazScratchBoard.getStrokeCount()")) === 0);
  await ev("KanvazCanvas.zoomReset(); 1"); await cdp.sleep(150);
  await drag(800, 500, 900, 500);
  check('the pen still draws without Space', (await ev("KanvazScratchBoard.getStrokeCount()")) === 1);
  await ev("KanvazScratchBoard.setTool('select'); 1");
  var before = await ev("JSON.stringify(KanvazScratchBoard.getState().strokes[0].points[0])");
  await ev("KanvazCanvas.zoomReset(); 1"); await cdp.sleep(150);
  await space('keyDown'); await drag(850, 500, 940, 550); await space('keyUp');
  check('Space+drag on a drawing pans and does not move it', before === await ev("JSON.stringify(KanvazScratchBoard.getState().strokes[0].points[0])") && (await view()).tx > 40);
  /* a release that happens while another window is in front */
  await space('keyDown'); await ev("window.dispatchEvent(new Event('blur')); 1"); await cdp.sleep(100);
  await ev("KanvazCanvas.zoomReset(); 1"); c = await centre();
  await drag(c.x, c.y, c.x + 60, c.y + 30);
  check('after the window loses focus Space is no longer held', (await view()).tx === 0 && (await cardAt()) !== '300,250', await cardAt());
  await space('keyUp');

  /* ---- #67: line width and arrow heads follow the zoom ---- */
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); KanvazCanvas.zoomReset(); KanvazScratchBoard.setState({strokes:[{tool:'line',color:'#ff0000',width:16,opacity:1,points:[{x:200,y:400},{x:1000,y:400}]}]}); KanvazScratchBoard.redraw(); 1"); await cdp.sleep(300);
  async function thick(wx) {
    return await ev("(function(){var cv=document.getElementById('scratch-strokes-canvas'),c=cv.getContext('2d'),v=KanvazCanvas.getViewport(),x=Math.round(" + wx + "*v.scale+v.tx),d=c.getImageData(x,0,1,cv.height).data,n=0;for(var i=3;i<d.length;i+=4)if(d[i]>100)n++;return n})()");
  }
  var w1 = await thick(600);
  await ev("KanvazCanvas.setViewport ? KanvazCanvas.setViewport(0,0,0.25) : null; 1"); await cdp.sleep(100);
  if ((await view()).scale !== 0.25) { for (var k = 0; k < 30 && (await view()).scale > 0.3; k++) { await m('mouseWheel', 640, 400, { deltaX: 0, deltaY: 120 }); await cdp.sleep(30); } }
  await cdp.sleep(500);
  var s = (await view()).scale, w2 = await thick(600);
  check('#67: at 100 percent a 16 wide line is 16 pixels', Math.abs(w1 - 16) <= 2, w1);
  check('#67: zoomed out it is thinner by the same amount', s < 0.5 && Math.abs(w2 - 16 * s) <= 2, 'scale ' + s + ' width ' + w2);

  /* ---- keyboard in a dialog ---- */
  await ev("KanvazCanvas.zoomReset(); KanvazUI.showDialog('Test','Two buttons',[{label:'One',cls:''},{label:'Two',cls:''}]); 1"); await cdp.sleep(300);
  check('a dialog with no default holds the focus itself', (await ev("document.activeElement.id")) === 'dialog-box');
  await tab(); var f1 = await ev("document.activeElement.textContent");
  await tab(); var f2 = await ev("document.activeElement.textContent");
  await tab(); var f3 = await ev("document.activeElement.textContent");
  check('Tab walks the dialog buttons and stays inside', f1 === 'One' && f2 === 'Two' && f3 === 'One', [f1, f2, f3].join());
  await tab(true);
  check('Shift+Tab goes back', (await ev("document.activeElement.textContent")) === 'Two');
  check('Tab in a dialog does not hide the panels', await ev("document.getElementById('island').getClientRects().length > 0"));
  await ev("KanvazUI.closeDialog(); document.activeElement&&document.activeElement.blur(); 1"); await cdp.sleep(200);

  /* ---- an update restart waits for the save ---- */
  await ev("window.__save=KanvazBoards.saveBoard; window.__asked=0; KanvazBoards.saveBoard=function(done){window.__asked++; window.__done=done;}; KanvazApp.markDirty(); KanvazUpdateUI.ready('9.9.99'); 1"); await cdp.sleep(300);
  await ev("[].filter.call(document.querySelectorAll('button'),function(b){return b.textContent==='Restart now'})[0].click(); 1"); await cdp.sleep(300);
  await ev("[].filter.call(document.querySelectorAll('button'),function(b){return b.textContent==='Save and restart'})[0].click(); 1"); await cdp.sleep(400);
  check('Save and restart asks for a save', (await ev("window.__asked")) === 1);
  check('and does not install before the save answers', !(await ev("!!document.getElementById('update-overlay')")));
  await ev("window.__done(false); 1"); await cdp.sleep(400);
  check('a cancelled or failed save leaves Kanvaz open', !(await ev("!!document.getElementById('update-overlay')")));
  await ev("KanvazBoards.saveBoard=window.__save; KanvazApp.markClean(); 1");
  check('toasts are announced to screen readers', (await ev("document.getElementById('toast-container').getAttribute('aria-live')")) === 'polite');
  console.log('pass', pass, 'fail', fail);
};
