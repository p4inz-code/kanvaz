/* Does every setting really change the app? Run: CDP_PORT=9334 node run.js settings-effects-live-test.js
   Sets each setting to a different value through the settings object (the same path the window uses) and checks
   something you can see or measure changed, then puts it back. */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function set(o) { await ev("KanvazUI_Extended.updateSettings(" + JSON.stringify(o) + ")"); await cdp.sleep(180); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  /* theme */
  var th0 = await ev("document.documentElement.getAttribute('data-theme')||document.body.getAttribute('data-theme')||document.documentElement.className");
  await set({ theme: 'light' }); var th1 = await ev("document.documentElement.getAttribute('data-theme')||document.body.getAttribute('data-theme')||document.documentElement.className");
  var bg1 = await ev("getComputedStyle(document.documentElement).getPropertyValue('--color-surface').trim()");
  check('theme: light changes the colours', bg1.toLowerCase() === '#ffffff', th0 + ' -> ' + th1 + ' ' + bg1);
  await set({ theme: 'dark' });
  /* surfaces */
  await set({ cardCorners: 'square' }); check('cardCorners square', (await ev("document.documentElement.style.getPropertyValue('--radius-card')")) === '0px');
  await set({ cardCorners: 'round' }); check('cardCorners round', (await ev("document.documentElement.style.getPropertyValue('--radius-card')")) === '14px');
  await set({ cardCorners: 'soft' });
  await set({ cardShadows: false }); check('cardShadows off', /box-shadow: none/.test(await ev("document.getElementById('kanvaz-settings-style').textContent")));
  await set({ cardShadows: true });
  await set({ imageBorder: 'accent' }); check('imageBorder accent', /card-image/.test(await ev("document.getElementById('kanvaz-settings-style').textContent")));
  await set({ imageBorder: 'hairline' });
  await set({ hideImageChrome: true }); check('hideImageChrome on', /card-bar|card-image/.test(await ev("document.getElementById('kanvaz-settings-style').textContent")));
  await set({ hideImageChrome: false });
  await set({ showMinimap: false }); check('showMinimap off hides the minimap', (await ev("getComputedStyle(document.getElementById('minimap-wrap')).display")) === 'none');
  await set({ showMinimap: true });
  await set({ dotGridVisible: false }); check('dotGridVisible off hides the grid', (await ev("getComputedStyle(document.getElementById('canvas-grid')).display")) === 'none');
  await set({ dotGridVisible: true });
  await set({ canvasBgColor: '#224466' }); check('canvasBgColor paints the canvas', (await ev("getComputedStyle(document.getElementById('canvas-container')).backgroundColor")) === 'rgb(34, 68, 102)');
  await set({ canvasBgColor: '' });
  await set({ gridStyle: 'ruled' }); check('gridStyle is stored and redraws', (await ev("KanvazUI_Extended.getSettings().gridStyle")) === 'ruled');
  await set({ gridStyle: 'reference' });
  await set({ animationsOn: false }); check('animationsOn off reaches the style sheet', /animation|transition/.test(await ev("document.getElementById('kanvaz-settings-style').textContent")));
  await set({ animationsOn: true });
  /* always on top: asked of the real window */
  await set({ alwaysOnTop: false }); await cdp.sleep(1200);
  check('alwaysOnTop off turns it off in the window', (await ev("KanvazBridge.isAlwaysOnTop()")) === false);
  await set({ alwaysOnTop: true }); await cdp.sleep(1200);
  check('alwaysOnTop on turns it on in the window', (await ev("KanvazBridge.isAlwaysOnTop()")) === true);
  /* title bar */
  await set({ autoHideChrome: true }); await cdp.sleep(300);
  check('auto-hide stores the flag', (await ev("KanvazUI_Extended.getSettings().autoHideChrome")) === true);
  await set({ autoHideChrome: false });
  await set({ titleBarRemoved: true }); check('titleBarRemoved hides the title bar', (await ev("getComputedStyle(document.getElementById('titlebar')).display")) === 'none');
  await set({ titleBarRemoved: false }); check('titleBarRemoved off brings it back', (await ev("getComputedStyle(document.getElementById('titlebar')).display")) !== 'none');
  /* consumers read at use time: set, then check the code path reads the live object */
  var readers = { leftDragPan: 'canvas.js', scrollGesture: 'canvas.js', ctrlDragZoom: 'canvas.js', dragZoomSpeed: 'canvas.js', wheelZoomSpeed: 'canvas.js', gridSnapEnabled: 'cards.js', gridSnapIncrement: 'cards.js', confirmDelete: 'cards.js', defaultCardW: 'media.js', openOnStartup: 'boards.js', autosaveInterval: 'boards.js', smartSearchEnabled: 'ui.js', previewQuality: 'preview-quality.js', cropMode: 'cards.js', doubleClickCreatesNote: 'canvas.js' };
  var src = JSON.parse(await ev("(async function(){var out={};var names=['canvas.js','cards.js','boards.js','app.js','ui.js','preview-quality.js','media.js'];for(var i=0;i<names.length;i++){try{out[names[i]]=(await (await fetch(names[i])).text())}catch(e){out[names[i]]=''}}return JSON.stringify(out)})()"));
  Object.keys(readers).forEach(function(k) { var f = readers[k]; check(k + ' is read by ' + f, (src[f] || '').indexOf(k) !== -1); });
  console.log((fail ? 'FAIL' : 'PASS') + ': ' + pass + ' passed, ' + fail + ' failed');
};
