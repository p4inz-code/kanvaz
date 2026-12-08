/* Issue 51: dragging the font size number in the text bar must change the size and keep the bar. Run: CDP_PORT=9352 node run.js size-drag-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });   /* the app window may not have OS focus while a test runs */
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y, button: 'none', buttons: 0 }, o || {})); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(200);
  var nid = await ev("KanvazCards.createNote(300,200).id"); await cdp.sleep(300);
  await ev("(function(){var b=document.querySelector('#" + nid + " .rich-body');b.focus();document.execCommand('insertText',false,'Hello big world');var r=document.createRange();r.selectNodeContents(b);var s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return 1})()");
  await cdp.sleep(500);
  var pos = JSON.parse(await ev("(function(){var b=document.querySelector('.rt-bar');var i=b&&b.querySelector('input[type=number]');if(!i)return 'null';var r=i.getBoundingClientRect();return JSON.stringify({on:b.classList.contains('on'),x:r.left+r.width/2,y:r.top+r.height/2,v:i.value})})()"));
  check('the bar is open with the words selected', pos && pos.on, JSON.stringify(pos));
  await m('mouseMoved', pos.x, pos.y); await cdp.sleep(100);
  await m('mousePressed', pos.x, pos.y, { button: 'left', buttons: 1, clickCount: 1 });
  for (var i = 1; i <= 12; i++) { await m('mouseMoved', pos.x + i * 4, pos.y, { button: 'left', buttons: 1 }); await cdp.sleep(30); }
  var mid = JSON.parse(await ev("(function(){var b=document.querySelector('.rt-bar');var i=b.querySelector('input[type=number]');return JSON.stringify({on:b.classList.contains('on'),v:i.value})})()"));
  check('the bar stays open while dragging', mid.on, JSON.stringify(mid));
  await m('mouseReleased', pos.x + 48, pos.y, { button: 'left', buttons: 0, clickCount: 1 }); await cdp.sleep(300);
  var after = JSON.parse(await ev("(function(){var b=document.querySelector('.rt-bar');var i=b.querySelector('input[type=number]');var bd=document.querySelector('#" + nid + " .rich-body');return JSON.stringify({on:b.classList.contains('on'),v:i.value,html:bd.innerHTML.slice(0,160)})})()"));
  check('the bar is still open after the drag', after.on, JSON.stringify(after));
  check('the size went up', parseFloat(after.v) > 15, JSON.stringify(after));
  check('the words got the new size', /font-size:\s*\d+px/.test(after.html), after.html);
  console.log('pass', pass, 'fail', fail);
};
