/* 9.9.13 live checks: #59 stacking and drawings behind cards, #60 Ctrl+drag zoom over a card, #61 mouse bindings, #62 arrow start,
   #63 fill options, #64 tool tray remembered, #65 pen pressure inside a stroke.
   Run: CDP_PORT=9360 node run.js batch-9913-live-test.js   (use a fresh --user-data-dir) */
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
    await cdp.sleep(150);
  }
  async function fresh() {
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
    await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
    await ev("KanvazCards.clearAll(); KanvazCanvas.zoomReset(); KanvazScratchBoard.clearStrokes && KanvazScratchBoard.clearStrokes(); 1"); await cdp.sleep(300);
  }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await fresh();

  /* ---- 64: the tool tray starts open and is remembered ---- */
  check('64: the tool tray is open on a new profile', await ev("document.getElementById('island').classList.contains('open')"));
  await ev("document.getElementById('btn-island-tray').click()"); await cdp.sleep(300);
  check('64: clicking the arrow closes it', !(await ev("document.getElementById('island').classList.contains('open')")));
  await cdp.sleep(1200);
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  check('64: a closed tray stays closed after a restart', !(await ev("document.getElementById('island').classList.contains('open')")));
  await ev("document.getElementById('btn-island-tray').click()"); await cdp.sleep(1200);
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  check('64: an open tray stays open after a restart', await ev("document.getElementById('island').classList.contains('open')"));
  await fresh();

  /* ---- 63 and 62: style bar ---- */
  await ev("KanvazScratchBoard.setTool('rect')"); await cdp.sleep(300);
  check('63: Fill is on by default for a new shape', await ev("document.getElementById('ssb-fill').checked"));
  check('63: the fill colour option shows with it', (await ev("getComputedStyle(document.getElementById('ssb-fcwrap')).display")) !== 'none');
  await ev("document.getElementById('ssb-fill').click()"); await cdp.sleep(200);
  check('63: unticking Fill hides the options at once', (await ev("getComputedStyle(document.getElementById('ssb-fcwrap')).display")) === 'none');
  await ev("document.getElementById('ssb-fill').click()"); await cdp.sleep(200);
  check('63: ticking Fill shows the options at once, without reselecting', (await ev("getComputedStyle(document.getElementById('ssb-fcwrap')).display")) !== 'none');
  await ev("KanvazScratchBoard.setTool('arrow')"); await cdp.sleep(300);
  check('62: an Arrow start option exists', (await ev("getComputedStyle(document.getElementById('ssb-tlwrap')).display")) !== 'none');
  await ev("(function(){var t=document.getElementById('ssb-tl');t.value='dot';t.dispatchEvent(new Event('change',{bubbles:true}));return 1})()");
  await drag(500, 300, 800, 300);
  var arrow = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState().strokes.filter(function(s){return s.tool==='arrow'}).map(function(s){return {tail:s.tail,head:s.head}}))"));
  check('62: the new arrow keeps a dot at its start', arrow.length === 1 && arrow[0].tail === 'dot', JSON.stringify(arrow));
  var saved = await ev("JSON.stringify(KanvazScratchBoard.getState().strokes.length)");
  await ev("KanvazScratchBoard.setTool('select')");

  /* ---- 59: stacking cards, and drawings behind cards ---- */
  await fresh();
  var a = await ev("KanvazCards.createNote(200,200).id"), b = await ev("KanvazCards.createNote(240,230).id"); await cdp.sleep(300);
  await ev("KanvazCards.setCardStack('" + a + "','front')"); await cdp.sleep(100);
  var za = parseInt(await ev("document.getElementById('" + a + "').style.zIndex"), 10), zb = parseInt(await ev("document.getElementById('" + b + "').style.zIndex"), 10);
  check('59: a card kept in front is above the others', za > zb, za + ' vs ' + zb);
  await ev("KanvazCards.bringToFront('" + b + "')"); await cdp.sleep(100);
  zb = parseInt(await ev("document.getElementById('" + b + "').style.zIndex"), 10);
  check('59: Bring to Front does not lift a card over one kept in front', za > zb, za + ' vs ' + zb);
  await ev("KanvazCards.setCardStack('" + a + "','back')"); await cdp.sleep(100);
  za = parseInt(await ev("document.getElementById('" + a + "').style.zIndex"), 10);
  check('59: a card kept behind is below the others', za < zb, za + ' vs ' + zb);
  var kept = await ev("JSON.stringify((KanvazCards.getAll()['" + a + "']||{}).stack)");
  check('59: the setting is stored on the card', kept === '"back"', kept);
  await ev("KanvazCards.clearAll(); 1");
  await ev("KanvazScratchBoard.clearStrokes(); KanvazScratchBoard.setTool('pen')"); await cdp.sleep(300);
  await ev("(function(){var b=document.getElementById('ssb-back');b.checked=true;b.dispatchEvent(new Event('change',{bubbles:true}));return 1})()");
  await drag(400, 400, 700, 400);
  var pix = await ev("(function(){var f=document.getElementById('scratch-strokes-canvas').getContext('2d'),k=document.getElementById('scratch-back-canvas').getContext('2d');function n(c){var d=c.getImageData(0,0,c.canvas.width,c.canvas.height).data,t=0;for(var i=3;i<d.length;i+=4)if(d[i]>0)t++;return t}return JSON.stringify({front:n(f),back:n(k)})})()");
  pix = JSON.parse(pix);
  check('59: a drawing marked Behind is painted on the layer under the cards', pix.back > 50 && pix.front === 0, JSON.stringify(pix));
  var flag = await ev("JSON.stringify(KanvazScratchBoard.getState().strokes[0].back)");
  check('59: the stroke stores that it is behind', flag === 'true', flag);

  /* ---- 65: pen pressure changes the width inside one stroke ---- */
  await fresh();
  await ev("KanvazUI_Extended.updateSettings({penPressure:true}); KanvazScratchBoard.setTool('pen')"); await cdp.sleep(300);
  await drag(400, 500, 800, 500, { pt: 'pen', force: function(i) { return 0.1 + i * 0.07; } });
  var ks = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState().strokes.map(function(s){return s.points.map(function(p){return p.k})}))"));
  check('65: the pen stroke records a width factor for each point', ks.length === 1 && ks[0].filter(function(v) { return typeof v === 'number'; }).length >= 8, JSON.stringify(ks).slice(0, 160));
  if (ks.length && ks[0].length > 3) {
    var first = ks[0].filter(function(v) { return typeof v === 'number'; });
    check('65: pressing harder makes the line thicker within the same stroke', first[first.length - 1] > first[0] + 0.3, JSON.stringify(first));
  }
  var inkWidth = await ev("(function(){var cv=document.getElementById('scratch-strokes-canvas'),c=cv.getContext('2d'),L=cv.getBoundingClientRect().left;function col(x){var t=0;x=Math.round(x-L);for(var y=0;y<c.canvas.height;y++){if(c.getImageData(x,y,1,1).data[3]>40)t++}return t}return JSON.stringify([col(450),col(780)])})()");
  var iw = JSON.parse(inkWidth);
  check('65: the drawn line is thinner at the light end than at the firm end', iw[1] > iw[0], inkWidth);

  /* ---- 60 and 61: mouse gestures over a card ---- */
  await fresh();
  await ev("KanvazUI_Extended.updateSettings({ctrlDragZoom:true,mouseZoom:'ctrl',mousePan:'alt',mouseSelect:'ctrl'}); 1");
  var id = await ev("KanvazCards.createNote(300,200).id"); await cdp.sleep(400);
  var box = JSON.parse(await ev("(function(){var r=document.getElementById('" + id + "').getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2})})()"));
  var s0 = await ev("KanvazCanvas.getViewport().scale");
  await drag(box.x, box.y, box.x, box.y - 120, { mod: 2 });
  var s1 = await ev("KanvazCanvas.getViewport().scale");
  check('60: Ctrl+left-drag over a card zooms', Math.abs(s1 - s0) > 0.05, s0 + ' -> ' + s1);
  var cardMoved = JSON.parse(await ev("(function(){var c=KanvazCards.getAll()['" + id + "'];return JSON.stringify({x:c.x,y:c.y})})()"));
  check('60: the card did not move while zooming', cardMoved.x === 300 && cardMoved.y === 200, JSON.stringify(cardMoved));
  await ev("KanvazCanvas.zoomReset(); 1"); await cdp.sleep(200);
  box = JSON.parse(await ev("(function(){var r=document.getElementById('" + id + "').getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2})})()"));
  await ev('KanvazCards.deselectAll()'); await cdp.sleep(100);
  await m('mouseMoved', box.x, box.y, { modifiers: 2 });
  await m('mousePressed', box.x, box.y, { button: 'left', buttons: 1, clickCount: 1, modifiers: 2 }); await m('mouseReleased', box.x, box.y, { button: 'left', buttons: 0, clickCount: 1, modifiers: 2 });
  await cdp.sleep(300);
  check('60: a Ctrl+click that does not move still selects the card', (await ev("KanvazCards.getSelectedIds().indexOf('" + id + "') !== -1")));
  /* 61: rebind pan to Shift, zoom to Alt */
  await ev("KanvazCards.deselectAll(); KanvazUI_Extended.updateSettings({mousePan:'shift',mouseZoom:'ctrl+shift'}); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(300);
  var v0 = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  await drag(box.x, box.y, box.x + 100, box.y + 60, { mod: 8 });   /* Shift */
  var v1 = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  check('61: Shift+left-drag pans after rebinding it', Math.abs(v1.tx - v0.tx) > 30 || Math.abs(v1.ty - v0.ty) > 20, JSON.stringify([v0, v1]).slice(0, 200));
  await ev("KanvazCanvas.zoomReset(); 1"); await cdp.sleep(200);
  var v2 = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  await drag(box.x, box.y, box.x + 100, box.y + 60, { mod: 1 });   /* Alt, no longer pan */
  var v3 = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  check('61: Alt+left-drag no longer pans', Math.abs(v3.tx - v2.tx) < 5 && Math.abs(v3.ty - v2.ty) < 5, JSON.stringify([v2, v3]).slice(0, 200));
  console.log('pass', pass, 'fail', fail);
};
