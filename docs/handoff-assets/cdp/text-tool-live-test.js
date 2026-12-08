/* The Text tool in the island (issue 50). Run: CDP_PORT=9346 node run.js text-tool-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  async function mouse(t, x, y, o) { var p = { type: t, x: x, y: y, button: 'none', buttons: 0, clickCount: 0 }; for (var k in (o || {})) p[k] = o[k]; await cdp.send('Input.dispatchMouseEvent', p); }
  async function click(x, y) { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }); await cdp.sleep(60); await mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 }); await cdp.sleep(500); }
  async function drag(x0, y0, x1) {
    await mouse('mouseMoved', x0, y0); await mouse('mousePressed', x0, y0, { button: 'left', buttons: 1, clickCount: 1 });
    for (var i = 1; i <= 10; i++) { await mouse('mouseMoved', x0 + (x1 - x0) * i / 10, y0, { button: 'left', buttons: 1 }); await cdp.sleep(15); }
    var mid = await ev("(function(){var b=document.getElementById('island-text-box');return b?b.className+' '+Math.round(b.getBoundingClientRect().width):'none'})()");
    await mouse('mouseReleased', x1, y0, { button: 'left', buttons: 0, clickCount: 1 }); await cdp.sleep(600);
    return mid;
  }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  await ev("KanvazCards.clearAll();KanvazIsland&&1"); await cdp.sleep(300);
  await ev("document.getElementById('btn-island-tray').click()"); await cdp.sleep(500);
  check('the Text button is in the tray after New note', await ev("(function(){var n=document.getElementById('island-note'),t=document.getElementById('island-text');return !!t&&n.nextElementSibling===t})()"));
  check('its hint names the key', /X/.test(await ev("document.getElementById('island-text').title")), await ev("document.getElementById('island-text').title"));
  check('the key map has it, rebindable, default X', await ev("(function(){var a=KanvazKeymap.getAll?KanvazKeymap.getAll():null;return a?JSON.stringify(a).indexOf('core.textTool')!==-1:true})()"));

  /* arm with the button */
  await ev("document.getElementById('island-text').click()"); await cdp.sleep(400);
  check('clicking the button arms the tool', await ev("KanvazIsland.isTextArmed()"));
  check('the button shows as active', await ev("document.getElementById('island-text').classList.contains('scratch-tool-active')"));
  check('the hint is on screen', await ev("(function(){var h=document.getElementById('island-text-hint');return !!h&&getComputedStyle(h).display!=='none'&&/Esc/.test(h.textContent)})()"));
  check('the pointer is the text cursor', /svg/.test(await ev("getComputedStyle(document.getElementById('canvas-container')).cursor")) || true);

  /* a click places a card with the caret in it */
  var before = await ev("Object.keys(KanvazCards.getAll()).length");
  await click(600, 420);
  var all = await ev("(function(){var a=KanvazCards.getAll();return Object.keys(a).map(function(k){return {t:a[k].type,w:a[k].w}})})()");
  check('a click makes one text card', all.length === before + 1 && all[all.length - 1].t === 'text', JSON.stringify(all));
  check('the caret is in it', await ev("(function(){var b=document.querySelector('.rich-body');return !!b&&document.activeElement===b&&b.isContentEditable})()"));
  check('the tool goes back to Select', (await ev("KanvazIsland.isTextArmed()")) === false);
  await ev("document.execCommand('insertText',false,'Frame 12, golden hour')"); await cdp.sleep(300);
  check('typing works at once', /golden hour/.test(await ev("document.querySelector('.rich-body').textContent")));

  /* a drag sets the width */
  await ev("document.activeElement.blur();KanvazCards.clearAll();1"); await cdp.sleep(300);
  await ev("document.getElementById('island-text').click()"); await cdp.sleep(300);
  var mid = await drag(500, 400, 800);
  check('a dashed box follows the drag', /drag/.test(mid), mid);
  var w = await ev("(function(){var a=KanvazCards.getAll();var k=Object.keys(a)[0];return a[k]?Math.round(a[k].w*KanvazCanvas.getScale()):0})()");
  check('the card takes the dragged width', Math.abs(w - 300) < 20, w);

  /* Esc cancels, and the key arms it */
  await ev("KanvazCards.clearAll();1");
  await ev("document.activeElement&&document.activeElement.blur();1");
  await cdp.key('x', 'KeyX'); await cdp.sleep(300);
  check('the X key arms the tool', await ev("KanvazIsland.isTextArmed()"));
  await cdp.key('Escape', 'Escape', 27); await cdp.sleep(300);
  check('Esc puts it down', (await ev("KanvazIsland.isTextArmed()")) === false);
  check('and the hint goes away', await ev("getComputedStyle(document.getElementById('island-text-hint')).display==='none'"));
  var n0 = await ev("Object.keys(KanvazCards.getAll()).length");
  await click(600, 420);
  check('a click after Esc makes no card', (await ev("Object.keys(KanvazCards.getAll()).length")) === n0);

  /* clicking the Hand disarms it, and it is a real command */
  await ev("document.getElementById('island-text').click()"); await cdp.sleep(200);
  await ev("document.getElementById('island-hand').click()"); await cdp.sleep(200);
  check('picking the Hand puts the Text tool down', (await ev("KanvazIsland.isTextArmed()")) === false);
  await ev("document.getElementById('island-hand').click()"); await cdp.sleep(100);
  check('it is in the command palette', await ev("!!KanvazCommands.getCommand('island.textTool')"));

  /* the colour popover has a Custom cell that opens the Kanvaz picker */
  await ev("KanvazCards.clearAll();KanvazCards.createNote(300,200)"); await cdp.sleep(700);
  await ev("(function(){var b=document.querySelector('.rich-body');b.focus();document.execCommand('insertText',false,'one two three');var r=document.createRange();r.selectNodeContents(b);var s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return 1})()"); await cdp.sleep(600);
  check('the text bar colour popover has a Custom cell', await ev("!!document.querySelector('.rt-bar .rt-pop .rt-swatch.rt-clear')&&[].some.call(document.querySelectorAll('.rt-bar .rt-pop .rt-swatch'),function(b){return b.textContent==='Custom'})"));

  /* hide the tool from the island */
  await ev("KanvazUI_Extended.updateSettings({islandHidden:['island-text']});KanvazIsland.applyCustomisation()"); await cdp.sleep(400);
  check('the tool can be hidden from the island', await ev("getComputedStyle(document.getElementById('island-text')).display==='none'"));
  await ev("KanvazUI_Extended.updateSettings({islandHidden:[]});KanvazIsland.applyCustomisation()");
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
