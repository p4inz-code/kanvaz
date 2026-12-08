/* Issue 56: text can be much bigger than 72 px. Run: CDP_PORT=9354 node run.js big-text-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(200);
  var nid = await ev("KanvazCards.createNote(300,200).id"); await cdp.sleep(300);
  await ev("(function(){var b=document.querySelector('#" + nid + " .rich-body');b.focus();document.execCommand('insertText',false,'Big');var r=document.createRange();r.selectNodeContents(b);var s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return 1})()");
  await cdp.sleep(400);
  var max = await ev("document.querySelector('.rt-bar input[type=number]').max");
  check('the size box allows up to 400', parseInt(max, 10) === 400, max);
  await ev("(function(){var i=document.querySelector('.rt-bar input[type=number]');i.value='300';i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));return 1})()");
  await cdp.sleep(500);
  var html = await ev("document.querySelector('#" + nid + " .rich-body').innerHTML");
  check('300 px is applied to the words', /font-size:\s*300px/.test(html), html);
  var kept = await ev("KanvazRichText.sanitize('<span style=\"font-size:300px\">a</span>')");
  check('300 px survives saving', /300px/.test(kept), kept);
  var huge = await ev("KanvazRichText.sanitize('<span style=\"font-size:9999px\">a</span>')");
  check('9999 px is still refused', huge.indexOf('9999') === -1, huge);
  console.log('pass', pass, 'fail', fail);
};
