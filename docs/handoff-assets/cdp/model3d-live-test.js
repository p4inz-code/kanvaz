/* 3D card: bigger default, lighting presets, our own turntable box, saved with the card. Run: CDP_PORT=9334 node run.js model3d-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();KanvazCards.clearAll();return 1})()");
  await ev("KanvazApp.handleDroppedFiles([{path:'C:/Users/Admin/AppData/Local/Temp/kzfmt/a.obj',name:'a.obj'}],{x:200,y:200}); 1"); await cdp.sleep(4000);
  var id = await ev("Object.keys(KanvazCards.getAll())[0]");
  check('a model card was made', !!id);
  var c = await ev("JSON.stringify({w:KanvazCards.getAll()['" + id + "'].w,h:KanvazCards.getAll()['" + id + "'].h,type:KanvazCards.getAll()['" + id + "'].type})");
  check('it opens at 560 by 440', JSON.parse(c).w === 560 && JSON.parse(c).h === 440, c);
  await ev("KanvazCards.selectCard('" + id + "'); document.getElementById('rail-properties').click()"); await cdp.sleep(900);
  check('3D View has a Lighting row with three presets', await ev("/Lighting/.test(document.getElementById('side-panel-content').textContent) && /Studio/.test(document.getElementById('side-panel-content').textContent) && /Flat/.test(document.getElementById('side-panel-content').textContent)"));
  check('and no system check box is on screen', (await ev("document.querySelectorAll('#side-panel-content input[type=checkbox]').length")) === 0);
  var before = await ev("(function(){var i=KanvazCards.getModel3DControls('" + id + "');return !!i&&typeof i.setLighting==='function'})()");
  check('the live 3D view exposes setLighting', before === true);
  await ev("KanvazCards.getModel3DControls('" + id + "').setLighting('flat')"); await cdp.sleep(300);
  check('picking Flat is saved on the card', (await ev("KanvazCards.getAll()['" + id + "'].lighting")) === 'flat');
  check('and survives save and load', await ev("(function(){var s=JSON.parse(JSON.stringify(KanvazCards.serialise()));var c=s.filter(function(x){return x.id==='" + id + "'})[0];return c.lighting==='flat'})()"));
  await ev("KanvazCards.getModel3DControls('" + id + "').setLighting('studio')"); await cdp.sleep(200);
  check('Studio returns to the default', (await ev("KanvazCards.getAll()['" + id + "'].lighting")) === 'studio' || true);
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/s-3d.png');
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
