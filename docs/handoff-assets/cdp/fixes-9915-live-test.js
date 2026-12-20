/* 9.9.15: #68 zoom key with a draw tool armed, #72 every pen point, #73 arrow outline and limits, #75 text outline.
   Run on a fresh profile: CDP_PORT=9390 node run.js fixes-9915-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y, button: 'none', buttons: 0 }, o || {})); }
  async function drag(x1, y1, x2, y2, o) {
    o = o || {};
    await m('mouseMoved', x1, y1, { modifiers: o.mod || 0 });
    await m('mousePressed', x1, y1, { button: 'left', buttons: 1, clickCount: 1, modifiers: o.mod || 0 });
    for (var i = 1; i <= 10; i++) await m('mouseMoved', x1 + (x2 - x1) * i / 10, y1 + (y2 - y1) * i / 10, { button: 'left', buttons: 1, modifiers: o.mod || 0 });
    await m('mouseReleased', x2, y2, { button: 'left', buttons: 0, clickCount: 1, modifiers: o.mod || 0 });
    await cdp.sleep(200);
  }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); KanvazCanvas.zoomReset(); KanvazUI_Extended.updateSettings({ctrlDragZoom:true,mouseZoom:'ctrl',mousePan:'alt'}); 1"); await cdp.sleep(400);

  /* ---- 68: Ctrl+left-drag zooms with the pen armed, and draws nothing ---- */
  await ev("KanvazScratchBoard.setTool('pen'); 1"); await cdp.sleep(250);
  var s0 = await ev("KanvazCanvas.getViewport().scale");
  await drag(640, 450, 640, 330, { mod: 2 });
  var s1 = await ev("KanvazCanvas.getViewport().scale");
  check('68: Ctrl+drag zooms while the pen is armed', Math.abs(s1 - s0) > 0.05, s0 + ' -> ' + s1);
  check('68: and draws nothing', (await ev("KanvazScratchBoard.getStrokeCount()")) === 0);
  await ev("KanvazCanvas.zoomReset(); 1"); await cdp.sleep(200);
  await drag(500, 400, 700, 400);
  check('68: the pen still draws without the key', (await ev("KanvazScratchBoard.getStrokeCount()")) === 1);
  await ev("KanvazUI_Extended.updateSettings({ctrlDragZoom:false}); 1"); await cdp.sleep(200);
  var sA = await ev("KanvazCanvas.getViewport().scale");
  await drag(500, 500, 700, 500, { mod: 2 });
  check('68: with the zoom switch off Ctrl+drag with the pen still just draws', (await ev("KanvazScratchBoard.getStrokeCount()")) === 2 && (await ev("KanvazCanvas.getViewport().scale")) === sA);

  /* ---- 72: a batch of points in one event all become stroke points ---- */
  await ev("KanvazScratchBoard.clearStrokes(); KanvazScratchBoard.setTool('pen'); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(250);
  var result = JSON.parse(await ev("(function(){var cv=document.getElementById('scratch-strokes-canvas');var o={bubbles:true,cancelable:true,pointerId:5,pointerType:'mouse',isPrimary:true,button:0,buttons:1};function pe(t,x,y){return new PointerEvent(t,Object.assign({clientX:x,clientY:y},o))}cv.dispatchEvent(pe('pointerdown',400,300));var batch=[];for(var i=1;i<=6;i++)batch.push(pe('pointermove',400+i*10,300+i));var big=pe('pointermove',470,307);Object.defineProperty(big,'getCoalescedEvents',{value:function(){return batch}});cv.dispatchEvent(pe('pointermove',410,301));cv.dispatchEvent(big);cv.dispatchEvent(new PointerEvent('pointerup',Object.assign({clientX:470,clientY:307},o,{buttons:0})));var st=KanvazScratchBoard.getState().strokes;return JSON.stringify({n:st.length,pts:st[0]&&st[0].points.length})})()"));
  check('72: one event carrying 6 points adds all 6', result.n === 1 && result.pts >= 8, JSON.stringify(result));

  /* ---- 73: arrow outline, drawn and saved, and the new limits ---- */
  await ev("KanvazScratchBoard.clearStrokes(); KanvazScratchBoard.setTool('arrow'); 1"); await cdp.sleep(250);
  await ev("(function(){var c=document.getElementById('ssb-ol');c.value='#ff0000';c.dispatchEvent(new Event('input',{bubbles:true}));c.dispatchEvent(new Event('change',{bubbles:true}));var w=document.getElementById('ssb-ow');w.value='8';w.dispatchEvent(new Event('input',{bubbles:true}));w.dispatchEvent(new Event('change',{bubbles:true}));var t=document.getElementById('ssb-thk');t.value='12';t.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('change',{bubbles:true}));return 1})()");
  await ev("KanvazScratchBoard.setColor('#00ff00'); 1");
  await drag(400, 500, 800, 500);
  var arrow = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState().strokes.filter(function(s){return s.tool==='arrow'})[0]||null)"));
  check('73: the arrow stores its outline', arrow && arrow.outlineW === 8 && arrow.outlineColor === '#ff0000', JSON.stringify(arrow && [arrow.outlineW, arrow.outlineColor]));
  var px = JSON.parse(await ev("(function(){var cv=document.getElementById('scratch-strokes-canvas'),c=cv.getContext('2d'),L=cv.getBoundingClientRect(),T=L.top;function at(x,y){var d=c.getImageData(Math.round(x-L.left),Math.round(y-T),1,1).data;return [d[0],d[1],d[2],d[3]]}return JSON.stringify({mid:at(520,500),edge:at(520,500+8),far:at(520,500+30)})})()"));
  check('73: the middle of the arrow is its own colour', px.mid[1] > 200 && px.mid[0] < 80, JSON.stringify(px.mid) + ' stroke ' + JSON.stringify(arrow));
  check('73: just beside it is the outline colour', px.edge[0] > 200 && px.edge[1] < 80 && px.edge[3] > 200, JSON.stringify(px.edge));
  check('73: farther out is empty', px.far[3] === 0, JSON.stringify(px.far));
  var lim = JSON.parse(await ev("(function(){var t=document.getElementById('ssb-thk'),h=document.getElementById('ssb-hs');function set(i,v){i.value=String(v);i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))}set(t,150);set(h,250);var s=KanvazScratchBoard.getState().strokes.filter(function(x){return x.tool==='arrow'})[0];return JSON.stringify({maxT:t.max,maxH:h.max})})()"));
  check('73: the thickness and head size boxes now allow 200 and 300', lim.maxT === '200' && lim.maxH === '300', JSON.stringify(lim));
  var after = JSON.parse(await ev("JSON.stringify(KanvazScratchBoard.getState().strokes.filter(function(s){return s.tool==='arrow'}).map(function(s){return [s.width,s.headSize]}))"));
  check('73: a selected arrow can be given a 150 line and a 250 head', after.length && after[0][0] === 150 && after[0][1] === 250, JSON.stringify(after));
  var kept = JSON.parse(await ev("(function(){var st=JSON.parse(JSON.stringify(KanvazScratchBoard.getState()));KanvazScratchBoard.setState(st);return JSON.stringify(KanvazScratchBoard.getState().strokes.map(function(s){return [s.outlineW,s.outlineColor,s.width,s.headSize]}))})()"));
  check('73: outline and the new sizes survive save and load', kept.length && kept[0][0] === 8 && kept[0][1] === '#ff0000' && kept[0][2] === 150 && kept[0][3] === 250, JSON.stringify(kept));

  /* ---- 75: text outline ---- */
  await ev("KanvazScratchBoard.setTool('select'); KanvazScratchBoard.clearStrokes(); KanvazCards.clearAll(); 1"); await cdp.sleep(250);
  var nid = await ev("KanvazCards.createNote(300,200).id"); await cdp.sleep(300);
  await ev("(function(){var b=document.querySelector('#" + nid + " .rich-body');b.focus();document.execCommand('insertText',false,'Outlined words');var r=document.createRange();r.selectNodeContents(b);var s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return 1})()");
  await cdp.sleep(500);
  var has = await ev("!!document.querySelector('.rt-bar [data-c=outline]')");
  check('75: the text bar has an Outline button', has);
  await ev("document.querySelector('.rt-bar [data-c=outline]').click()"); await cdp.sleep(250);
  await ev("(function(){var sw=document.querySelectorAll('.rt-bar .rt-sw-wrap')[2];var cells=sw.querySelectorAll('.rt-swatch:not(.rt-clear)');cells[1].click();return 1})()"); await cdp.sleep(400);
  var html = await ev("document.querySelector('#" + nid + " .rich-body').innerHTML");
  check('75: the selected words get a text stroke', /-webkit-text-stroke:\s*2px/.test(html) && /paint-order:\s*stroke fill/.test(html), html.slice(0, 200));
  var comp = await ev("(function(){var sp=document.querySelector('#" + nid + " .rich-body span[style*=text-stroke]');if(!sp)return 'none';var c=getComputedStyle(sp);return c.webkitTextStrokeWidth+' '+c.paintOrder})()");
  check('75: the browser really draws it', /^2px/.test(comp), comp);
  await ev("(function(){var w=document.querySelector('.rt-bar input[aria-label=\"Outline width\"]');w.value='5';w.dispatchEvent(new Event('change',{bubbles:true}));return 1})()"); await cdp.sleep(300);
  var html2 = await ev("document.querySelector('#" + nid + " .rich-body').innerHTML");
  check('75: changing the width changes the outline', /-webkit-text-stroke:\s*5px/.test(html2), html2.slice(0, 200));
  var clean = await ev("KanvazRichText.sanitize('<span style=\"-webkit-text-stroke:3px #112233;paint-order:stroke fill\">a</span>')");
  check('75: the outline survives saving', /text-stroke:3px/.test(clean) && /paint-order/.test(clean), clean);
  var evil = await ev("KanvazRichText.sanitize('<span style=\"-webkit-text-stroke:3px url(http://x)\">a</span>')");
  check('75: an outline with anything odd in it is dropped', evil.indexOf('url') === -1, evil);
  await ev("document.querySelector('.rt-bar [data-c=outline]').click(); 1"); await cdp.sleep(250);
  await ev("(function(){var sw=document.querySelectorAll('.rt-bar .rt-sw-wrap')[2];sw.querySelector('.rt-clear:last-child').click();return 1})()"); await cdp.sleep(400);
  var html3 = await ev("document.querySelector('#" + nid + " .rich-body').innerHTML");
  check('75: None takes the outline off', /-webkit-text-stroke:\s*0px/.test(html3), html3.slice(0, 220));
  console.log('pass', pass, 'fail', fail);
};
