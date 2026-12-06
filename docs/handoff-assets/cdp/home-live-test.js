/* The Home window: draws, shows real data, every row works. Run: CDP_PORT=9334 node run.js home-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  var T = 'C:/Users/Admin/AppData/Local/Temp/';
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(5000);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  await ev("var s=document.getElementById('startup-screen'); if(s) s.remove(); document.body.classList.remove('home-open'); KanvazBoards.showHomeScreen(); 1"); await cdp.sleep(900);
  check('Home opens as an overlay', await ev("!!document.getElementById('startup-screen') && document.body.classList.contains('home-open')"));
  var box = await ev("(function(){var r=document.querySelector('.hm-card').getBoundingClientRect();return [r.width,r.height,r.left+r.width/2,innerWidth/2]})()");
  check('the card is 600 px wide and centred', Math.abs(box[0] - 600) < 14 && Math.abs(box[2] - box[3]) < 3, JSON.stringify(box));
  check('four real slides', (await ev("document.querySelectorAll('.hm-slide').length")) === 4 && (await ev("[].every.call(document.querySelectorAll('.hm-slide'),function(i){return i.complete&&i.naturalWidth>100})")));
  check('it shows the real version', /^\d+\.\d+\.\d+$/.test(await ev("document.querySelector('.hm-ver').textContent")) && (await ev("document.querySelector('.hm-ver').textContent")) === require('F:/OBL/Kanvaz/package.json').version);
  check('templates are listed from the real manifest', (await ev("document.body.textContent.indexOf('All templates (21)')")) > -1);
  await cdp.shot(T + 's-home-real.png');
  /* slideshow advances */
  var a = await ev("[].findIndex.call(document.querySelectorAll('.hm-slide'),function(i){return i.classList.contains('on')})");
  await ev("document.querySelectorAll('.hm-tick')[2].click()"); await cdp.sleep(200);
  check('a tick jumps to its slide', (await ev("[].findIndex.call(document.querySelectorAll('.hm-slide'),function(i){return i.classList.contains('on')})")) === 2, a);
  /* arrow keys move through rows */
  await ev("document.querySelector('.hm-it').focus()");
  await cdp.key('ArrowDown', 'ArrowDown', 40); await cdp.sleep(100);
  check('ArrowDown moves focus to the next row', (await ev("document.querySelectorAll('.hm-it')[1]===document.activeElement")));
  /* skip chip */
  var before = await ev("KanvazUI_Extended.getSettings().openOnStartup");
  await ev("document.querySelector('.hm-chips button[role=checkbox]').click()"); await cdp.sleep(250);
  check('Dont show on start flips the setting', (await ev("KanvazUI_Extended.getSettings().openOnStartup")) === !before);
  await ev("document.querySelector('.hm-chips button[role=checkbox]').click()"); await cdp.sleep(250);
  check('and flips it back', (await ev("KanvazUI_Extended.getSettings().openOnStartup")) === before);
  /* settings row */
  console.log('rows', await ev("[].map.call(document.querySelectorAll('.hm-it'),function(r){return r.textContent}).join('|')"));
  await ev("[].filter.call(document.querySelectorAll('.hm-it'),function(r){return /Settings/.test(r.textContent)})[0].click()"); await cdp.sleep(500);
  check('the Settings row closes Home and opens Settings', (await ev("!document.getElementById('startup-screen') && KanvazSettingsWindow.isOpen()")));
  await ev("KanvazSettingsWindow.close()");
  /* template row */
  await ev("KanvazBoards.showHomeScreen()"); await cdp.sleep(700);
  await ev("KanvazTaskTracker.deserialise([])");
  await ev("[].filter.call(document.querySelectorAll('.hm-it'),function(r){return /Mood board/i.test(r.textContent)})[0].click()"); await cdp.sleep(1200);
  check('a template row closes Home and builds the board', (await ev("!document.getElementById('startup-screen') && Object.keys(KanvazCards.getAll()).length >= 9 && KanvazTaskTracker.getAll().length >= 3")));
  /* blank board + escape */
  await ev("KanvazBoards.showHomeScreen()"); await cdp.sleep(700);
  await cdp.key('Escape', 'Escape', 27); await cdp.sleep(250);
  check('Escape closes Home', (await ev("!document.getElementById('startup-screen') && !document.body.classList.contains('home-open')")));
  /* recover row is hidden when there is nothing to recover */
  await ev("KanvazBoards.showHomeScreen()"); await cdp.sleep(900);
  check('no Recover row when there is nothing to recover', !(await ev("/Recover|Nothing to recover/.test(document.querySelector('.hm-card').textContent)")));
  check('only two small islands, on one line', (await ev("document.querySelectorAll('.hm-chips .hm-chip').length")) === 2 && (await ev("(function(){var c=document.querySelectorAll('.hm-chips .hm-chip');return Math.abs(c[0].getBoundingClientRect().top-c[1].getBoundingClientRect().top)<4})()")));
  /* a click on the board closes it, like Blender */
  await cdp.click(await ev('innerWidth-120'), await ev('innerHeight-140')); await cdp.sleep(300);
  check('a click on the board closes Home', !(await ev("!!document.getElementById('startup-screen')")));
  await ev("KanvazBoards.showHomeScreen()"); await cdp.sleep(800);
  /* light + high contrast render */
  for (var th of [['light', false], ['dark', true]]) {
    await ev("KanvazUI_Extended.updateSettings({theme:'" + th[0] + "',highContrast:" + th[1] + "})"); await cdp.sleep(500);
    await cdp.shot(T + 's-home-' + th[0] + (th[1] ? '-hc' : '') + '.png');
  }
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false})");
  await ev("var s=document.getElementById('startup-screen'); if(s) KanvazBoards.closeStartup?0:0; 1");
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
