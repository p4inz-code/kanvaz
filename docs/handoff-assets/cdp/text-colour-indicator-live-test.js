/* Issue 55: the text colour button shows the colour of the selected words. Run: CDP_PORT=9353 node run.js text-colour-indicator-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });   /* the app window may not have OS focus while a test runs */
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(200);
  var nid = await ev("KanvazCards.createNote(300,200).id"); await cdp.sleep(300);
  await ev("(function(){var b=document.querySelector('#" + nid + " .rich-body');b.focus();b.innerHTML='<div>plain <span style=\"color:#ff3344\">red words</span></div>';var sp=b.querySelector('span');var r=document.createRange();r.selectNodeContents(sp);var s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return 1})()");
  await cdp.sleep(500);
  var v = JSON.parse(await ev("(function(){var b=document.querySelector('.rt-bar [data-c=color]');return JSON.stringify({cur:b.style.getPropertyValue('--rt-cur'),aria:b.getAttribute('aria-label')})})()"));
  check('the text colour button carries the selected colour', /255,\s*51,\s*68|#ff3344/i.test(v.cur), JSON.stringify(v));
  check('its label says the colour', /now/.test(v.aria), v.aria);
  await ev("(function(){var b=document.querySelector('#" + nid + " .rich-body');var r=document.createRange();r.setStart(b.firstChild.firstChild,0);r.setEnd(b.firstChild.firstChild,5);var s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return 1})()");
  await cdp.sleep(400);
  var v2 = await ev("document.querySelector('.rt-bar [data-c=color]').style.getPropertyValue('--rt-cur')");
  check('plain words show the default colour, not red', !/255,\s*51,\s*68/.test(v2), v2);
  console.log('pass', pass, 'fail', fail);
};
