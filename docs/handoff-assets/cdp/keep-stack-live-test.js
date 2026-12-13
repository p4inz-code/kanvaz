/* Issue 59: the Keep buttons in Properties set the card to In front, Behind or Normal. Run on a fresh profile: CDP_PORT=9361 node run.js keep-stack-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); 1");
  var id = await ev("KanvazCards.createNote(300,200).id"); await cdp.sleep(300);
  await ev("KanvazCards.selectCard('" + id + "'); KanvazSidePanel.showSection('properties'); 1"); await cdp.sleep(700);
  var has = await ev("!!document.querySelector('[data-stack=\"front\"]')");
  check('Properties shows the Keep buttons', has);
  await ev("document.querySelector('[data-stack=\"front\"]').click()"); await cdp.sleep(200);
  check('In front sets the card', (await ev("KanvazCards.getAll()['" + id + "'].stack")) === 'front');
  check('the button shows it is on', (await ev("document.querySelector('[data-stack=\"front\"]').getAttribute('aria-pressed')")) === 'true');
  await ev("document.querySelector('[data-stack=\"back\"]').click()"); await cdp.sleep(200);
  check('Behind sets the card', (await ev("KanvazCards.getAll()['" + id + "'].stack")) === 'back');
  await ev("document.querySelector('[data-stack=\"\"]').click()"); await cdp.sleep(200);
  check('Normal clears it', !(await ev("KanvazCards.getAll()['" + id + "'].stack")));
  console.log('pass', pass, 'fail', fail);
};
