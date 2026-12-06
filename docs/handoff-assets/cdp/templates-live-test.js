/* Every bundled template loads into a real board with frames, a Start here note and starter tasks. Run: CDP_PORT=9334 node run.js templates-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  var list = await ev("KanvazBridge.listTemplates ? KanvazBridge.listTemplates().then(function(r){return r.templates||r}) : Promise.resolve([])");
  check('the bridge lists 21 templates', list.length === 21, list.length);
  for (var i = 0; i < list.length; i++) {
    var e = list[i];
    await ev("KanvazTaskTracker.deserialise([])");
    var ok = await ev("KanvazBoards.useTemplate(" + JSON.stringify({ id: e.id, name: e.name }) + ").then(function(){return true})");
    await cdp.sleep(350);
    var s = await ev("(function(){var a=KanvazCards.getAll(),ids=Object.keys(a);return {n:ids.length,frames:ids.filter(function(k){return a[k].frame}).length,start:ids.filter(function(k){return a[k].name==='Start here'}).length,tasks:KanvazTaskTracker.getAll().length,dom:document.querySelectorAll('.card').length}})()");
    check(e.id + ' loads cards', s.n >= 9 && s.dom === s.n, JSON.stringify(s));
    check(e.id + ' has frames, a Start here note and tasks', s.frames >= 2 && s.start === 1 && s.tasks >= 3, JSON.stringify(s));
  }
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
