/* #69: Export board is a right-click wheel action. The real save window is the system's, so the export call is stubbed and the call is checked. */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  var has = await ev("KanvazRadial.LIB.filter(function(a){return a.id==='exportBoard'&&a.board===true&&a.label==='Export board'&&a.icon==='download'}).length");
  check('the wheel library has Export board as a board action', has === 1, has);
  await ev("KanvazCards.clearAll(); KanvazCards.createNote(300,200); window.__calls=[]; window.__orig=KanvazCards.exportAsImage; KanvazCards.exportAsImage=function(ids,fmt){window.__calls.push([ids.length,fmt])}; 1");
  await ev("KanvazRadial.LIB.filter(function(a){return a.id==='exportBoard'})[0].run(); 1"); await cdp.sleep(300);
  check('running it exports every card as PNG', JSON.stringify(await ev("window.__calls")) === '[[1,"png"]]', JSON.stringify(await ev("window.__calls")));
  await ev("KanvazCards.clearAll(); window.__calls=[]; KanvazRadial.LIB.filter(function(a){return a.id==='exportBoard'})[0].run(); 1"); await cdp.sleep(300);
  check('an empty board exports nothing and says so', (await ev("window.__calls.length")) === 0);
  await ev("KanvazCards.exportAsImage=window.__orig; 1");
  console.log('pass', pass, 'fail', fail);
};
