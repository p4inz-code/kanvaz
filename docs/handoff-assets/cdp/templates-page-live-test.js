/* 9.9.16: the Templates page. Run on a fresh profile: CDP_PORT=9390 node run.js templates-page-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();document.body.classList.remove('home-open');return 1})()");
  await ev("KanvazCards.clearAll(); 1");

  var list = await ev("KanvazBridge.listTemplates().then(function(r){return r.templates})");
  await ev("KanvazTemplatesWindow.open(); 1"); await cdp.sleep(2500);
  check('the page opens as a dialog', await ev("!!document.querySelector('.tw-win[role=dialog]')"));
  var n = await ev("document.querySelectorAll('.tw-card').length");
  check('one card per real template (' + list.length + ')', n === list.length, n);
  var th = await ev("(function(){var c=document.querySelectorAll('.tw-card'),ok=0,t=0;for(var i=0;i<c.length;i++){t+=1;if(c[i].querySelectorAll('.tw-svg rect').length>0)ok++}return ok+'/'+t})()");
  check('every card has a picture drawn from its real cards', th === list.length + '/' + list.length, th);
  var cts = await ev("[].map.call(document.querySelectorAll('.tw-ct'),function(e){return e.textContent}).join('|')");
  check('every card shows a real card count', cts.split('|').every(function(x) { return /^\d+ cards?$/.test(x); }), cts);

  /* search */
  await ev("(function(){var i=document.querySelector('.tw-win .sw-search input');i.value='film';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await cdp.sleep(300);
  var sn = await ev("[].map.call(document.querySelectorAll('.tw-nm b'),function(e){return e.textContent}).join('|')");
  check('search narrows the list', sn.length > 0 && sn.toLowerCase().indexOf('film') > -1 && sn.split('|').length < list.length, sn);
  await ev("(function(){var i=document.querySelector('.tw-win .sw-search input');i.value='zzzzqq';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await cdp.sleep(300);
  check('no match says so', /No template matches/.test(await ev("document.querySelector('.tw-grid').textContent")));
  await ev("(function(){var i=document.querySelector('.tw-win .sw-search input');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await cdp.sleep(300);

  /* filters */
  await ev("[].filter.call(document.querySelectorAll('.tw-win .sw-seg button'),function(b){return b.textContent==='Yours'})[0].click(); 1"); await cdp.sleep(300);
  check('Yours is empty on a fresh profile and says how to add one', /no templates yet/i.test(await ev("document.querySelector('.tw-grid').textContent")));
  await ev("[].filter.call(document.querySelectorAll('.tw-win .sw-seg button'),function(b){return b.textContent==='All'})[0].click(); 1"); await cdp.sleep(300);

  /* details strip and Use */
  var first = list[0];
  await ev("document.querySelector('.tw-card').click(); 1"); await cdp.sleep(300);
  var foot = await ev("document.querySelector('.tw-foot').textContent");
  check('picking a card shows its name and who it is for', foot.indexOf(first.name) > -1 && (!first.audience || foot.indexOf(first.audience) > -1), foot.slice(0, 120));
  var th2 = await ev("(function(){var c=document.querySelectorAll('.tw-card'),ok=0;for(var i=0;i<c.length;i++){if(c[i].querySelectorAll('.tw-svg rect').length>0&&/cards?$/.test(c[i].querySelector('.tw-ct').textContent))ok++}return ok+'/'+c.length})()");
  check('pictures and counts are still there after picking a card', th2 === list.length + '/' + list.length, th2);
  check('Use template is enabled after picking', (await ev("document.querySelector('.tw-go').disabled")) === false);
  await ev("document.querySelector('.tw-go').click(); 1"); await cdp.sleep(2500);
  check('Use starts a board with that template\'s cards and closes the page', (await ev("KanvazCards.serialise().length")) > 3 && !(await ev("KanvazTemplatesWindow.isOpen()")));

  /* save, then it appears under Yours, then delete */
  await ev("KanvazTemplatesWindow.open(); 1"); await cdp.sleep(1500);
  await ev("[].filter.call(document.querySelectorAll('.tw-bar .tw-btn'),function(b){return /Save this board/.test(b.textContent)})[0].click(); 1"); await cdp.sleep(300);
  await ev("(function(){var i=document.querySelectorAll('.tw-save input');i[0].value='Test layout';i[1].value='made by the live test';[].filter.call(document.querySelectorAll('.tw-save .tw-btn'),function(b){return b.textContent==='Save'})[0].click();return 1})()"); await cdp.sleep(1500);
  var own = await ev("[].map.call(document.querySelectorAll('.tw-card'),function(c){return c.textContent}).filter(function(t){return /Test layout/.test(t)&&/Yours/.test(t)}).length");
  check('a saved template shows up marked Yours', own === 1, own);
  await ev("[].filter.call(document.querySelectorAll('.tw-card'),function(c){return /Test layout/.test(c.textContent)})[0].click(); 1"); await cdp.sleep(300);
  check('Delete only appears for your own', (await ev("!!document.querySelector('.tw-bad')")) === true);
  await ev("document.querySelector('.tw-bad').click(); 1"); await cdp.sleep(1500);
  check('delete removes it', (await ev("[].filter.call(document.querySelectorAll('.tw-card'),function(c){return /Test layout/.test(c.textContent)}).length")) === 0);
  await ev("document.querySelector('.tw-card').click(); 1"); await cdp.sleep(200);
  check('no Delete on a bundled template', (await ev("!!document.querySelector('.tw-bad')")) === false);

  /* keyboard and entry points */
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); 1"); await cdp.sleep(300);
  check('Escape closes it', (await ev("KanvazTemplatesWindow.isOpen()")) === false);
  await ev("(function(){var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.title==='Start from Template'})[0];if(!b){KanvazSidePanel.showSection('boards')}return 1})()"); await cdp.sleep(500);
  await ev("[].filter.call(document.querySelectorAll('button'),function(x){return x.title==='Start from Template'})[0].click(); 1"); await cdp.sleep(1200);
  check('the Boards panel Template button opens the page', await ev("KanvazTemplatesWindow.isOpen()"));
  await ev("KanvazTemplatesWindow.close(); 1");

  /* contrast of the main button in every theme, and the page stays inside the window */
  function lum(c) { var a = c.map(function(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  var modes = [['dark', false], ['light', false], ['dark', true], ['light', true]];
  for (var m = 0; m < modes.length; m++) {
    await ev("KanvazUI_Extended.updateSettings({theme:'" + modes[m][0] + "',highContrast:" + modes[m][1] + "}); KanvazTemplatesWindow.open(); 1"); await cdp.sleep(1500);
    await ev("document.querySelector('.tw-card').click(); 1"); await cdp.sleep(300);
    var cols = JSON.parse(await ev("(function(){function p(s){var m=s.match(/[\\d.]+/g);return m.slice(0,3).map(Number)}var b=document.querySelector('.tw-go'),c=getComputedStyle(b);var w=getComputedStyle(document.querySelector('.tw-win'));var r=document.querySelector('.tw-win').getBoundingClientRect();return JSON.stringify({fg:p(c.color),bg:p(c.backgroundColor),fits:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})})()"));
    var l1 = lum(cols.fg), l2 = lum(cols.bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    check('Use button passes AA in ' + modes[m].join(' hc='), ratio >= 4.5, ratio.toFixed(2));
    check('the page fits the window in ' + modes[m].join(' hc='), cols.fits);
    await ev("KanvazTemplatesWindow.close(); 1");
  }
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false}); KanvazTemplatesWindow.open(); 1"); await cdp.sleep(1500);
  await ev("document.querySelectorAll('.tw-card')[1].click(); 1"); await cdp.sleep(300);
  var png = await cdp.send('Page.captureScreenshot', { format: 'png' });
  require('fs').writeFileSync('F:/OBL/Kanvaz/docs/handoff-assets/templates-page.png', Buffer.from(png.data, 'base64'));
  await ev("KanvazTemplatesWindow.close(); 1");
  console.log('pass', pass, 'fail', fail);
};
