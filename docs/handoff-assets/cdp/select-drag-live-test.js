/* Issue 49: dragging over text that is being edited selects words, it does not move the card. A drag on text that is not being edited still moves the card.
   Run: CDP_PORT=9345 node run.js select-drag-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function mouse(t, x, y, o) { var p = { type: t, x: x, y: y, button: 'none', buttons: 0, clickCount: 0 }; for (var k in (o || {})) p[k] = o[k]; await cdp.send('Input.dispatchMouseEvent', p); }
  async function drag(x0, y0, x1, y1) {
    await mouse('mouseMoved', x0, y0); await mouse('mousePressed', x0, y0, { button: 'left', buttons: 1, clickCount: 1 });
    for (var i = 1; i <= 14; i++) { await mouse('mouseMoved', x0 + (x1 - x0) * i / 14, y0 + (y1 - y0) * i / 14, { button: 'left', buttons: 1 }); await cdp.sleep(15); }
    await mouse('mouseReleased', x1, y1, { button: 'left', buttons: 0, clickCount: 1 }); await cdp.sleep(300);
  }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  var geo = "(function(){var b=document.querySelector('.rich-body');var c=b.closest('.card').getBoundingClientRect();var r=b.getBoundingClientRect();return {c:[c.left,c.top],b:[r.left,r.top,r.width,r.height],sel:String(window.getSelection())}})()";
  for (var kind of ['note', 'text']) {
    await ev("KanvazCards.clearAll();KanvazCanvas.zoomReset();1"); await cdp.sleep(300);
    await ev(kind === 'note' ? "KanvazCards.createNote(300,200)" : "KanvazCards.createTextCard(300,200)"); await cdp.sleep(800);
    await ev("(function(){var b=document.querySelector('.rich-body');b.focus();document.execCommand('insertText',false,'one two three four five six seven');return 1})()"); await cdp.sleep(400);
    var g0 = await ev(geo);
    await drag(g0.b[0] + 20, g0.b[1] + 14, g0.b[0] + g0.b[2] * 0.7, g0.b[1] + 14);
    var g1 = await ev(geo);
    check(kind + ': a drag over text being edited does not move the card', Math.abs(g1.c[0] - g0.c[0]) < 2 && Math.abs(g1.c[1] - g0.c[1]) < 2, g1.c[0] - g0.c[0]);
    check(kind + ': it selects words', g1.sel.length > 3, JSON.stringify(g1.sel));
    /* leave the text, then a drag moves the card as before */
    await ev("document.activeElement&&document.activeElement.blur();getSelection().removeAllRanges();1"); await cdp.sleep(300);
    var g2 = await ev(geo);
    await drag(g2.b[0] + 20, g2.b[1] + 14, g2.b[0] + 160, g2.b[1] + 14);
    var g3 = await ev(geo);
    check(kind + ': a drag on text that is not being edited still moves the card', g3.c[0] - g2.c[0] > 60, g3.c[0] - g2.c[0]);
  }
  /* a brand-new text card is ready to type in */
  await ev("KanvazCards.clearAll();1"); await ev("KanvazCards.createTextCard(300,200)"); await cdp.sleep(600);
  check('a new text card can be typed in at once', await ev("(function(){var b=document.querySelector('.rich-body');return document.activeElement===b&&b.isContentEditable})()"));
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
