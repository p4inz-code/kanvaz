/* 9.9.18 (issues 66 and 74). WRITTEN BUT NOT YET RUN: the owner asked for no live windows while he uses the PC.
   Run on a fresh profile when allowed: CDP_PORT=9390 node run.js bindings-arrows-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y, button: 'none', buttons: 0 }, o || {})); }
  async function drag(x1, y1, x2, y2, o) {
    o = o || {}; var btn = o.button || 'left', bits = { left: 1, right: 2, middle: 4 }[btn];
    await m('mouseMoved', x1, y1, { modifiers: o.mod || 0 });
    await m('mousePressed', x1, y1, { button: btn, buttons: bits, clickCount: 1, modifiers: o.mod || 0 });
    for (var i = 1; i <= 10; i++) await m('mouseMoved', x1 + (x2 - x1) * i / 10, y1 + (y2 - y1) * i / 10, { button: btn, buttons: bits, modifiers: o.mod || 0 });
    await m('mouseReleased', x2, y2, { button: btn, buttons: 0, clickCount: 1, modifiers: o.mod || 0 });
    await cdp.sleep(250);
  }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); KanvazCanvas.zoomReset(); 1");

  /* ---- 66: Settings capture box ---- */
  await ev("KanvazUI_Extended.updateSettings({mousePan:'alt',mouseZoom:'ctrl',mouseSelect:'ctrl',ctrlDragZoom:true}); KanvazSettingsWindow.open('canvas'); 1"); await cdp.sleep(800);
  var slots = await ev("document.querySelectorAll('.sw-bslot').length");
  check('the three gestures are capture boxes, not drop-downs', slots === 3, slots);
  check('they show the words, not the saved text', (await ev("[].map.call(document.querySelectorAll('.sw-bslot'),function(b){return b.textContent}).join('|')")) === 'Alt + Left|Ctrl + Left|Ctrl + Left');
  /* capture a held key plus left button for Pan */
  await ev("document.querySelectorAll('.sw-bslot')[0].click(); 1"); await cdp.sleep(200);
  check('clicking a box starts listening', await ev("document.querySelectorAll('.sw-bslot')[0].classList.contains('cap')"));
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81 }); await cdp.sleep(300);
  check('pressing a key binds it', (await ev("KanvazUI_Extended.getSettings().mousePan")) === 'k:KeyQ', await ev("KanvazUI_Extended.getSettings().mousePan"));
  /* a clash is asked about */
  /* with the real mouse: click the box, then Ctrl+click it */
  await ev("document.querySelectorAll('.sw-bslot')[1].scrollIntoView({block:'center'}); 1"); await cdp.sleep(200);
  async function slotAt(i) { return JSON.parse(await ev("(function(){var r=document.querySelectorAll('.sw-bslot')[" + i + "].getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2})})()")); }
  async function click(p, mod) { await m('mouseMoved', p.x, p.y, { modifiers: mod || 0 }); await m('mousePressed', p.x, p.y, { button: 'left', buttons: 1, clickCount: 1, modifiers: mod || 0 }); await m('mouseReleased', p.x, p.y, { button: 'left', clickCount: 1, modifiers: mod || 0 }); await cdp.sleep(300); }
  var p1 = await slotAt(1); await click(p1); p1 = await slotAt(1); await click(p1);
  check('a plain left press is refused', /Add a key/.test(await ev("document.querySelectorAll('.sw-bslot')[1].textContent")) && (await ev("KanvazUI_Extended.getSettings().mouseZoom")) === 'ctrl');
  p1 = await slotAt(1); await click(p1, 2); await cdp.sleep(300);
  check('the question stays after the real click ends', !(await ev("document.querySelectorAll('.sw-bnote')[1].hidden")) && !(await ev("document.querySelectorAll('.sw-bslot')[1].classList.contains('cap')")));
  check('the same gesture on another action is asked about', /already runs/.test(await ev("document.querySelectorAll('.sw-bnote')[1].textContent")));
  await ev("[].filter.call(document.querySelectorAll('.sw-bnote button'),function(b){return b.textContent==='Replace'})[0].click(); 1"); await cdp.sleep(400);
  check('Replace turns the other one off', (await ev("KanvazUI_Extended.getSettings().mouseSelect")) === 'off');
  await ev("KanvazSettingsWindow.close(); 1");

  /* the held key now pans: hold Q and drag over empty canvas */
  var tx0 = await ev("KanvazCanvas.getViewport().tx");
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81 });
  await drag(700, 500, 760, 520);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'q', code: 'KeyQ', windowsVirtualKeyCode: 81 });
  var tx1 = await ev("KanvazCanvas.getViewport().tx");
  check('holding Q and dragging pans the view', Math.abs(tx1 - tx0) > 20, tx0 + ' -> ' + tx1);
  /* a right-button binding does not open the wheel or the menu */
  await ev("KanvazUI_Extended.updateSettings({mousePan:'alt+right'}); 1");
  var tx2 = await ev("KanvazCanvas.getViewport().tx");
  await drag(700, 500, 760, 520, { button: 'right', mod: 1 });
  var tx3 = await ev("KanvazCanvas.getViewport().tx");
  check('Alt + Right drag pans', Math.abs(tx3 - tx2) > 20, tx2 + ' -> ' + tx3);
  check('and no wheel or menu opened', !(await ev("KanvazRadial.isOpen()")) && !(await ev("!!document.querySelector('.context-menu.visible, #context-menu.visible')")));
  await ev("KanvazUI_Extended.updateSettings({mousePan:'alt',mouseSelect:'ctrl'}); 1");

  /* ---- 74: arrow handles ---- */
  await ev("KanvazScratchBoard.clearStrokes(); KanvazScratchBoard.setTool('arrow'); 1"); await cdp.sleep(200);
  await drag(400, 500, 800, 500);
  await ev("KanvazScratchBoard.setTool('select'); 1"); await cdp.sleep(200);
  await drag(600, 500, 600, 500);   /* click the arrow to select it */
  var st0 = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState().strokes[0])"));
  var L = JSON.parse(await ev("(function(){var cv=document.getElementById('scratch-strokes-canvas'),r=cv.getBoundingClientRect();return JSON.stringify({l:r.left,t:r.top})})()"));
  /* handle positions: the ends are the arrow's points in screen space, the middle is on the line */
  var vp = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  function toScreen(p) { return { x: L.l + p.x * vp.scale + vp.tx, y: L.t + p.y * vp.scale + vp.ty }; }
  var A = toScreen(st0.points[0]), Bp = toScreen(st0.points[1]);
  await drag(A.x, A.y, A.x - 40, A.y - 60);
  var st1 = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState().strokes[0])"));
  check('dragging the start handle moves the start only', Math.abs(st1.points[0].x - st0.points[0].x) > 20 && Math.abs(st1.points[1].x - st0.points[1].x) < 1, JSON.stringify([st0.points, st1.points]));
  var mid = { x: (A.x - 40 + Bp.x) / 2, y: (A.y - 60 + Bp.y) / 2 };
  await drag(mid.x, mid.y, mid.x, mid.y - 80);
  var st2 = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState().strokes[0])"));
  check('dragging the middle handle bends the arrow', Math.abs(st2.bend || 0) > 0.1, st2.bend);
  var bar = JSON.parse(await ev("(function(){var b=document.querySelector('.ssb:not([hidden])').getBoundingClientRect();return JSON.stringify([b.left,b.right,innerWidth])})()"));
  check('the arrow style bar stays inside the window', bar[0] >= 0 && bar[1] <= bar[2], JSON.stringify(bar));
  console.log('pass', pass, 'fail', fail);
};
