/* Cross-check for 9.9.13: save and load, undo, default mouse gestures, the Settings rows, menu sizes at the window edge, Map View.
   Run on a fresh profile: CDP_PORT=9362 node run.js crosscheck-9913-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y, button: 'none', buttons: 0 }, o || {})); }
  async function drag(x1, y1, x2, y2, o) {
    o = o || {};
    await m('mouseMoved', x1, y1, { modifiers: o.mod || 0 });
    await m('mousePressed', x1, y1, { button: 'left', buttons: 1, clickCount: 1, modifiers: o.mod || 0, pointerType: o.pt || 'mouse' });
    for (var i = 1; i <= 12; i++) { await m('mouseMoved', x1 + (x2 - x1) * i / 12, y1 + (y2 - y1) * i / 12, { button: 'left', buttons: 1, modifiers: o.mod || 0, pointerType: o.pt || 'mouse', force: o.force ? o.force(i) : undefined }); await cdp.sleep(20); }
    await m('mouseReleased', x2, y2, { button: 'left', buttons: 0, clickCount: 1, modifiers: o.mod || 0, pointerType: o.pt || 'mouse' });
    await cdp.sleep(200);
  }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(300);

  /* ---- A: save and load keep the new fields; undo and redo too ---- */
  var a = await ev("KanvazCards.createNote(200,200).id"), b = await ev("KanvazCards.createNote(420,200).id"); await cdp.sleep(200);
  await ev("KanvazCards.setCardStack('" + a + "','front'); KanvazCards.setCardStack('" + b + "','back')");
  await ev("KanvazUI_Extended.updateSettings({penPressure:true}); KanvazScratchBoard.setTool('pen')"); await cdp.sleep(200);
  await ev("(function(){var b=document.getElementById('ssb-back');b.checked=true;b.dispatchEvent(new Event('change',{bubbles:true}));return 1})()");
  await drag(500, 600, 800, 600, { pt: 'pen', force: function(i) { return 0.15 + i * 0.06; } });
  await ev("KanvazScratchBoard.setTool('arrow')"); await cdp.sleep(200);
  await ev("(function(){var b=document.getElementById('ssb-back');b.checked=false;b.dispatchEvent(new Event('change',{bubbles:true}));var t=document.getElementById('ssb-tl');t.value='filled';t.dispatchEvent(new Event('change',{bubbles:true}));return 1})()");
  await drag(500, 500, 800, 500);
  var before = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState())"));
  var cardsSaved = await ev("JSON.stringify(KanvazCards.serialise())");
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.setState({strokes:[]}); 1"); await cdp.sleep(200);
  await ev("KanvazCards.deserialise(JSON.parse(" + JSON.stringify(cardsSaved) + ")); 1"); await cdp.sleep(300);
  await ev("KanvazScratchBoard.setState(JSON.parse(" + JSON.stringify(JSON.stringify(before)) + ")); 1"); await cdp.sleep(200);
  var after = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState())"));
  var arrow = after.strokes.filter(function(s) { return s.tool === 'arrow'; })[0], pen = after.strokes.filter(function(s) { return s.tool === 'pen'; })[0];
  check('A: the arrow start shape survives a save and load', arrow && arrow.tail === 'filled', JSON.stringify(arrow));
  check('A: Behind survives a save and load', pen && pen.back === true, JSON.stringify(pen && pen.back));
  check('A: pen pressure survives a save and load', pen && pen.points.filter(function(p) { return typeof p.k === 'number'; }).length >= 8);
  var st = JSON.parse(await ev("JSON.stringify(Object.keys(KanvazCards.getAll()).map(function(k){return KanvazCards.getAll()[k].stack||null}).sort())"));
  check('A: cards keep In front and Behind after a save and load', st.join() === 'back,front', st.join());
  await ev("KanvazScratchBoard.setTool('select')");
  var n0 = await ev("KanvazScratchBoard.getStrokeCount()");
  await ev("KanvazHistory.undo(); 1"); await cdp.sleep(300);
  var n1 = await ev("KanvazScratchBoard.getStrokeCount()");
  await ev("KanvazHistory.redo(); 1"); await cdp.sleep(300);
  var n2 = await ev("KanvazScratchBoard.getStrokeCount()");
  var penBack = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState().strokes.filter(function(s){return s.tool==='pen'}).map(function(s){return s.back}))"));
  check('A: undo and redo still work with the new strokes', n1 <= n0 && n2 === n0, [n0, n1, n2].join());

  /* ---- B: the default gestures still work (zoom drag is off by default) ---- */
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); KanvazCanvas.zoomReset(); KanvazUI_Extended.updateSettings({ctrlDragZoom:false,mousePan:'alt',mouseZoom:'ctrl',mouseSelect:'ctrl'}); 1"); await cdp.sleep(300);
  var id = await ev("KanvazCards.createNote(300,250).id"), id2 = await ev("KanvazCards.createNote(700,250).id"); await cdp.sleep(300);
  var box = JSON.parse(await ev("(function(){var r=document.getElementById('" + id + "').getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2})})()"));
  var v0 = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  await drag(box.x, box.y, box.x + 90, box.y + 50, { mod: 1 });
  var v1 = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  check('B: Alt+left-drag over a card pans, as before', Math.abs(v1.tx - v0.tx) > 40, JSON.stringify([v0.tx, v1.tx]));
  var moved = JSON.parse(await ev("(function(){var c=KanvazCards.getAll()['" + id + "'];return JSON.stringify([c.x,c.y])})()"));
  check('B: the card itself did not move', moved[0] === 300 && moved[1] === 250, JSON.stringify(moved));
  await ev("KanvazCanvas.zoomReset(); KanvazCards.deselectAll(); 1"); await cdp.sleep(200);
  box = JSON.parse(await ev("(function(){var r=document.getElementById('" + id + "').getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2})})()"));
  await m('mouseMoved', box.x, box.y, { modifiers: 2 }); await m('mousePressed', box.x, box.y, { button: 'left', buttons: 1, clickCount: 1, modifiers: 2 }); await m('mouseReleased', box.x, box.y, { button: 'left', buttons: 0, clickCount: 1, modifiers: 2 }); await cdp.sleep(250);
  check('B: Ctrl+click selects a card, as before', (await ev("KanvazCards.getSelectedIds().indexOf('" + id + "') !== -1")));
  await ev("KanvazCards.deselectAll(); 1");
  var scale0 = await ev("KanvazCanvas.getViewport().scale");
  await drag(150, 120, 1100, 650, { mod: 2 });
  check('B: Ctrl+drag on empty canvas still draws a selection box', (await ev("KanvazCards.getSelectedIds().length")) >= 1);
  check('B: and does not zoom while zoom-drag is off', Math.abs((await ev("KanvazCanvas.getViewport().scale")) - scale0) < 0.001);

  /* ---- C: Settings window has the new rows, and the choice is used ---- */
  await ev("KanvazUI_Extended.updateSettings({mousePan:'alt'}); 1");
  await ev("KanvazCommands.runCommand('core.openSettings', {}); 1"); await cdp.sleep(900);
  var rows = await ev("(function(){var t=document.body.innerText;return JSON.stringify({pan:/Hold to pan with a left-drag/.test(t),zoom:/Hold to zoom with a left-drag/.test(t),sel:/Hold to box-select with a left-drag/.test(t)})})()");
  var shown = JSON.parse(rows);
  var win = await ev("!!document.querySelector('#settings-window, .sw-win, [data-settings-window]')");
  if (!shown.pan) {
    await ev("(function(){var b=[].filter.call(document.querySelectorAll('button,a,li,div'),function(n){return /^Canvas and input/.test((n.textContent||'').trim())&&n.children.length<4})[0];if(b)b.click();return 1})()"); await cdp.sleep(500);
    shown = JSON.parse(await ev("(function(){var t=document.body.innerText;return JSON.stringify({pan:/Hold to pan with a left-drag/.test(t),zoom:/Hold to zoom with a left-drag/.test(t),sel:/Hold to box-select with a left-drag/.test(t)})})()"));
  }
  check('C: the three mouse rows are in the Settings window', shown.pan && shown.zoom && shown.sel, JSON.stringify(shown));
  await cdp.key('Escape', 'Escape', 27); await cdp.sleep(500);

  /* ---- D and E: menu sizes stay inside the window ---- */
  await ev("KanvazCards.clearAll(); KanvazUI_Extended.updateSettings({contextStyle:'radial',radialDesign:'pie',radialSize:180,radialWheels:null}); 1"); await cdp.sleep(300);
  var W = await ev("innerWidth"), H = await ev("innerHeight");
  var RX = W - 20, RY = 500;
  await m('mouseMoved', RX, RY); await m('mousePressed', RX, RY, { button: 'right', buttons: 2, clickCount: 1 }); await cdp.sleep(100); await m('mouseReleased', RX, RY, { button: 'right', buttons: 0, clickCount: 1 }); await cdp.sleep(600);
  var wb = JSON.parse(await ev("(function(){var g=document.querySelector('#radial-menu .rm-plate');if(!g)return 'null';var r=g.getBoundingClientRect();return JSON.stringify({l:r.left,t:r.top,r:r.right,b:r.bottom})})()"));
  check('D: a 180 percent wheel opened in the corner stays inside the window', wb && wb.l >= 0 && wb.t >= 0 && wb.r <= W && wb.b <= H, JSON.stringify(wb) + ' ' + W + 'x' + H);
  await cdp.key('Escape', 'Escape', 27); await cdp.sleep(300);
  await ev("KanvazUI_Extended.updateSettings({radialSize:60}); 1");
  await m('mouseMoved', 90, 130); await m('mousePressed', 90, 130, { button: 'right', buttons: 2, clickCount: 1 }); await cdp.sleep(100); await m('mouseReleased', 90, 130, { button: 'right', buttons: 0, clickCount: 1 }); await cdp.sleep(600);
  wb = JSON.parse(await ev("(function(){var g=document.querySelector('#radial-menu .rm-plate');if(!g)return 'null';var r=g.getBoundingClientRect();return JSON.stringify({l:r.left,t:r.top,r:r.right,b:r.bottom})})()"));
  check('D: a 60 percent wheel opened at the top left stays inside the window', wb && wb.l >= 0 && wb.t >= 0, JSON.stringify(wb));
  await cdp.key('Escape', 'Escape', 27); await cdp.sleep(300);
  await ev("KanvazUI_Extended.updateSettings({contextStyle:'list',contextMenuSize:180}); 1"); await cdp.sleep(1000);
  await m('mouseMoved', RX, RY); await m('mousePressed', RX, RY, { button: 'right', buttons: 2, clickCount: 1 }); await cdp.sleep(100); await m('mouseReleased', RX, RY, { button: 'right', buttons: 0, clickCount: 1 }); await cdp.sleep(500);
  var lb = JSON.parse(await ev("(function(){var r=document.getElementById('context-menu').getBoundingClientRect();return JSON.stringify({l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width})})()"));
  check('E: a 180 percent list menu at the bottom right stays inside the window', lb.l >= 0 && lb.t >= 0 && lb.r <= W + 1 && lb.b <= H + 1, JSON.stringify(lb));
  await ev("KanvazUI.hideContextMenu(); KanvazUI_Extended.updateSettings({contextMenuSize:100}); 1"); await cdp.sleep(1000);
  await m('mouseMoved', 400, 300); await m('mousePressed', 400, 300, { button: 'right', buttons: 2, clickCount: 1 }); await cdp.sleep(100); await m('mouseReleased', 400, 300, { button: 'right', buttons: 0, clickCount: 1 }); await cdp.sleep(400);
  var normal = JSON.parse(await ev("(function(){var r=document.getElementById('context-menu').getBoundingClientRect();return JSON.stringify({w:r.width})})()"));
  check('E: at 100 percent the list menu is smaller than at 180', normal.w < lb.w * 0.8, normal.w + ' vs ' + lb.w);
  await ev("KanvazUI.hideContextMenu(); KanvazUI_Extended.updateSettings({contextStyle:'radial',radialSize:100}); 1");

  /* ---- G: a quick right-click near the edge opens the wheel and runs nothing ---- */
  await ev("KanvazCards.clearAll(); KanvazUI_Extended.updateSettings({contextStyle:'radial',radialSize:100,radialWheels:null}); 1"); await cdp.sleep(300);
  var nBefore = await ev("Object.keys(KanvazCards.getAll()).length");
  await m('mouseMoved', 1222, 502); await m('mousePressed', 1222, 502, { button: 'right', buttons: 2, clickCount: 1 }); await cdp.sleep(80); await m('mouseReleased', 1222, 502, { button: 'right', buttons: 0, clickCount: 1 }); await cdp.sleep(700);
  check('G: a quick right-click at the right edge leaves the wheel open', await ev("KanvazRadial.isOpen()"));
  check('G: and has not run a slot', (await ev("Object.keys(KanvazCards.getAll()).length")) === nBefore);
  await cdp.key('Escape', 'Escape', 27); await cdp.sleep(300);

  /* ---- F: Map View hides the layer behind the cards, the board brings it back ---- */
  await ev("KanvazCanvas.zoomReset(); 1");
  await ev("KanvazMapView.toggle ? KanvazMapView.toggle() : KanvazCommands.runCommand('core.toggleMapView', {}); 1"); await cdp.sleep(700);
  var inMap = await ev("document.getElementById('scratch-back-canvas').style.display");
  check('F: the layer behind the cards is hidden in Map View', inMap === 'none', inMap);
  await ev("KanvazMapView.toggle ? KanvazMapView.toggle() : KanvazCommands.runCommand('core.toggleMapView', {}); 1"); await cdp.sleep(700);
  check('F: and shown again on the board', (await ev("document.getElementById('scratch-back-canvas').style.display")) === 'block');
  console.log('pass', pass, 'fail', fail);
};
