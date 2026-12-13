/* Live check of pen and touch support. Run: CDP_PORT=9334 node run.js pen-touch-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  /* two-finger pan and pinch */
  var v0 = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 500, y: 500, id: 1 }, { x: 700, y: 500, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 460, y: 460, id: 1 }, { x: 740, y: 460, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 420, y: 440, id: 1 }, { x: 780, y: 440, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.sleep(200);
  var v1 = JSON.parse(await ev("JSON.stringify(KanvazCanvas.getViewport())"));
  check('pinch out zooms in', v1.scale > v0.scale * 1.4, v0.scale + ' -> ' + v1.scale);
  check('two fingers move the view', Math.abs(v1.tx - v0.tx) + Math.abs(v1.ty - v0.ty) > 20, JSON.stringify([v0.tx, v0.ty, v1.tx, v1.ty]));
  /* two-finger tap undoes */
  await ev("(function(){KanvazCards.createNote(200,200);return 1})()"); await cdp.sleep(300);
  var n0 = await ev("Object.keys(KanvazCards.getAll()).length");
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 900, y: 600, id: 1 }, { x: 960, y: 600, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.sleep(400);
  var n1 = await ev("Object.keys(KanvazCards.getAll()).length");
  check('two-finger tap undoes the last step', n1 === n0 - 1, n0 + ' -> ' + n1);
  /* long press opens the right-click menu path */
  await ev("window.__ctx=0;document.getElementById('canvas-container').addEventListener('contextmenu',function(){window.__ctx++},true)");
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 800, y: 700, id: 1 }] });
  await cdp.sleep(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  check('press and hold sends a context menu event', (await ev("window.__ctx")) >= 1);
  /* pen pressure */
  var w = JSON.parse(await ev("(async function(){KanvazScratchBoard.setActive(true);KanvazScratchBoard.setTool('pen');KanvazScratchBoard.setWidth(6);var cv=document.getElementById('scratch-strokes-canvas');var sleep=function(ms){return new Promise(function(f){setTimeout(f,ms)})};function stroke(pr,y){var o={bubbles:true,cancelable:true,pointerId:7,pointerType:'pen',isPrimary:true,button:0,buttons:1,pressure:pr};cv.dispatchEvent(new PointerEvent('pointerdown',Object.assign({clientX:400,clientY:y},o)));for(var i=1;i<=8;i++)cv.dispatchEvent(new PointerEvent('pointermove',Object.assign({clientX:400+i*30,clientY:y+i},o)));cv.dispatchEvent(new PointerEvent('pointerup',Object.assign({clientX:640,clientY:y+8,button:0,buttons:0,pressure:0},{bubbles:true,pointerId:7,pointerType:'pen',isPrimary:true})))}KanvazScratchBoard.setState({strokes:[]});stroke(0.15,300);await sleep(100);stroke(0.95,400);await sleep(100);var s=KanvazScratchBoard.getState().strokes;return JSON.stringify(s.map(function(x){var ks=x.points.map(function(p){return typeof p.k==='number'?p.k:1});return x.width*ks.reduce(function(a,b){return a+b},0)/ks.length}))})()"));
  check('light pressure draws thinner than firm pressure (average width across the stroke points)', w.length === 2 && w[0] < w[1], JSON.stringify(w));
  /* eraser end erases */
  var er = JSON.parse(await ev("(async function(){var cv=document.getElementById('scratch-strokes-canvas');var sleep=function(ms){return new Promise(function(f){setTimeout(f,ms)})};var before=KanvazScratchBoard.getStrokeCount();var o={bubbles:true,cancelable:true,pointerId:8,pointerType:'pen',isPrimary:true,button:5,buttons:32,pressure:0.5};cv.dispatchEvent(new PointerEvent('pointerdown',Object.assign({clientX:520,clientY:303},o)));cv.dispatchEvent(new PointerEvent('pointermove',Object.assign({clientX:522,clientY:304},o)));cv.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:8,pointerType:'pen',isPrimary:true,button:5,buttons:0,clientX:522,clientY:304}));await sleep(150);return JSON.stringify({before:before,after:KanvazScratchBoard.getStrokeCount()})})()"));
  check('the pen eraser end removes a stroke', er.after === er.before - 1, JSON.stringify(er));
  /* pen tablet mode switch */
  await ev("KanvazPenTouch.applyMode(true)"); await cdp.sleep(200);
  check('pen tablet mode sets Large density', (await ev("document.body.getAttribute('data-density')")) === 'large');
  await ev("KanvazUI_Extended.updateSettings({penTabletMode:false,density:'comfortable'})");
  console.log((fail ? 'FAIL' : 'PASS') + ': ' + pass + ' passed, ' + fail + ' failed');
};
