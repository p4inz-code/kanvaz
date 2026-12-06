/* Live check of the Settings window in the real app. Run: CDP_PORT=9334 node run.js settings-live-test.js
   For every group it opens the page, checks nothing overflows or sits under 12 px, then drives each control and
   checks the app really changed. Prints one line per check and a final PASS or FAIL count. */
module.exports = async function(cdp) {
  var fails = 0, passes = 0;
  function check(name, ok, extra) { if (ok) passes++; else { fails++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } }
  async function ev(code) { return cdp.eval(code); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.style.display='none';var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();KanvazSettingsWindow.close();KanvazSettingsWindow.open();return 1})()");
  await cdp.sleep(500);
  check('opening Settings does not focus the search box', (await ev("document.activeElement && document.activeElement.closest && !!document.activeElement.closest('.sw-search')")) === false);
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'/',bubbles:true}))"); await cdp.sleep(100);
  check('slash focuses the search box', (await ev("!!document.activeElement.closest('.sw-search')")) === true);
  await ev("document.activeElement.blur()");
  var groups = JSON.parse(await ev("JSON.stringify(KanvazSettingsWindow.groups().map(function(g){return g.name}))"));
  for (var gi = 0; gi < groups.length; gi++) {
    var g = groups[gi];
    var r = JSON.parse(await ev("(function(){var b=[].filter.call(document.querySelectorAll('.sw-rb'),function(x){return x.textContent.indexOf(" + JSON.stringify(g) + ")===0})[0];b.click();var w=document.querySelector('.sw-win').getBoundingClientRect();var bad=[],small=0;[].forEach.call(document.querySelectorAll('.sw-win .sw-body *'),function(e){var cs=getComputedStyle(e);if(cs.display==='none')return;var q=e.getBoundingClientRect();if(!q.width)return;var own=[].some.call(e.childNodes,function(n){return n.nodeType===3&&n.textContent.trim()});if(own&&parseFloat(cs.fontSize)<12)small++;if(q.right>w.right+1&&!e.closest('.sw-legacy'))bad.push(e.className)});return JSON.stringify({small:small,over:bad.slice(0,3),rows:document.querySelectorAll('.sw-row').length})})()"));
    check(g + ': no text under 12 px', r.small === 0, r.small + ' small');
    check(g + ': nothing sticks out of the window', r.over.length === 0, r.over.join(','));
  }
  /* live changes */
  async function open(group) { await ev("[].filter.call(document.querySelectorAll('.sw-rb'),function(x){return x.textContent.indexOf(" + JSON.stringify(group) + ")===0})[0].click()"); await cdp.sleep(150); }
  await open('Appearance');
  /* text size via keyboard on the slider */
  var before = await ev("getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')");
  await ev("var t=document.querySelector('.sw-track');t.focus();t.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}))");
  await cdp.sleep(200);
  var after = await ev("JSON.stringify({scale:getComputedStyle(document.documentElement).getPropertyValue('--ui-scale').trim(),attr:document.body.getAttribute('data-ui-scaled'),zoom:getComputedStyle(document.getElementById('side-panel')).zoom,setting:KanvazUI_Extended.getSettings().textSize})");
  after = JSON.parse(after);
  check('text size End key sets 200 percent', after.setting === 200 && after.scale === '2' && after.attr === 'yes', JSON.stringify(after));
  check('side panel is zoomed with the text size', Number(after.zoom) === 2, after.zoom);
  await ev("KanvazUI_Extended.updateSettings({textSize:100})");
  /* accent */
  await ev("KanvazSettingsWindow.refresh()");await cdp.sleep(100);
  await ev("document.querySelectorAll('.sw-dot')[2].click()");await cdp.sleep(200);
  var acc = await ev("getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim()");
  check('accent swatch changes --color-accent', acc === '#5ed3a0', acc);
  await ev("[].filter.call(document.querySelectorAll('.sw-auto'),function(x){return x.textContent==='Auto'})[0].click()");await cdp.sleep(200);
  acc = await ev("document.documentElement.style.getPropertyValue('--color-accent')");
  check('Auto removes the accent override', acc === '', acc);
  /* density */
  await ev("KanvazUI_Extended.updateSettings({density:'compact'})");await cdp.sleep(100);
  check('compact density sets the attribute', (await ev("document.body.getAttribute('data-density')")) === 'compact');
  await ev("KanvazUI_Extended.updateSettings({density:'comfortable'})");
  /* font */
  await ev("KanvazUI_Extended.updateSettings({uiFont:'Georgia',cardFont:'Courier New',monoFont:'Consolas'})");await cdp.sleep(150);
  var f = JSON.parse(await ev("JSON.stringify({ui:document.documentElement.style.getPropertyValue('--font-ui'),card:document.documentElement.style.getPropertyValue('--font-card'),mono:document.documentElement.style.getPropertyValue('--font-mono'),body:getComputedStyle(document.querySelector('.sw-n')).fontFamily})"));
  check('interface font is applied', /Georgia/.test(f.ui), f.ui);
  check('card font is applied', /Courier New/.test(f.card), f.card);
  check('mono font is applied', /Consolas/.test(f.mono), f.mono);
  await ev("KanvazUI_Extended.updateSettings({uiFont:'',cardFont:'',monoFont:''})");await cdp.sleep(100);
  check('fonts reset to the default', (await ev("document.documentElement.style.getPropertyValue('--font-ui')")) === '');
  /* search */
  await ev("var s=document.querySelector('.sw-search input');s.value='font';s.dispatchEvent(new Event('input'))");await cdp.sleep(150);
  var n = await ev("document.querySelectorAll('.sw-row').length");
  check('search "font" shows the font rows', n >= 4, 'rows ' + n);
  await ev("var s=document.querySelector('.sw-search input');s.value='';s.dispatchEvent(new Event('input'))");
  /* install group */
  await open('Window and install');
  var inst = await ev("JSON.stringify({info:document.querySelector('.sw-install')&&document.querySelector('.sw-install').textContent,buttons:[].map.call(document.querySelectorAll('.sw-btn'),function(b){return b.textContent})})");
  inst = JSON.parse(inst);
  check('install details are shown', /Kanvaz \d/.test(inst.info || ''), inst.info);
  check('repair, open, reinstall and uninstall buttons exist', ['Open the Doctor', 'Show', 'Open releases', 'Uninstall'].every(function(t) { return inst.buttons.indexOf(t) !== -1; }), inst.buttons.join('|'));
  /* reset all */
  await ev("KanvazUI_Extended.updateSettings({textSize:150,density:'compact',accentColor:'#ff8a5b'})");await cdp.sleep(100);
  await ev("KanvazSettingsWindow.refresh();[].filter.call(document.querySelectorAll('.sw-btn'),function(b){return b.textContent==='Reset all'})[0].click()");await cdp.sleep(300);
  var rs = JSON.parse(await ev("JSON.stringify(KanvazUI_Extended.getSettings())"));
  check('Reset all restores text size, density and accent', rs.textSize === 100 && rs.density === 'comfortable' && rs.accentColor === '', JSON.stringify([rs.textSize, rs.density, rs.accentColor]));
  console.log((fails ? 'FAIL' : 'PASS') + ': ' + passes + ' passed, ' + fails + ' failed');
};
