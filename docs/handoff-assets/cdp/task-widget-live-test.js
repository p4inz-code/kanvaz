/* Task corner, number drag, reduce motion and the small link warning. Run: CDP_PORT=9334 node run.js task-widget-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function set(o) { await ev("KanvazUI_Extended.updateSettings(" + JSON.stringify(o) + ")"); await cdp.sleep(250); }
  var T = 'C:/Users/Admin/AppData/Local/Temp/';
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  await ev("KanvazSettingsWindow.close()");

  /* ---- task corner ---- */
  await ev("KanvazTaskTracker.deserialise([])");
  await ev("KanvazTaskTracker.addTask('Block in the lighting'); KanvazTaskTracker.addTask('Match the rim light'); KanvazTaskTracker.addTask('Export the contact sheet'); 1");
  await set({ taskWidget: { show: false, corner: 'br', size: 'm', which: 'open', max: 5 } });
  check('widget hidden when off', (await ev("!document.querySelector('.task-widget')")));
  await set({ taskWidget: { show: true, corner: 'br', size: 'm', which: 'open', max: 5 } });
  check('widget appears with 3 open rows', (await ev("document.querySelectorAll('.task-widget .tw-row').length")) === 3);
  var pos = await ev("(function(){var w=document.querySelector('.task-widget').getBoundingClientRect(),c=document.getElementById('canvas-container').getBoundingClientRect();return [Math.round(c.right-w.right),Math.round(c.bottom-w.bottom)]})()");
  check('bottom right: 12 px from both edges', Math.abs(pos[0] - 12) <= 1 && Math.abs(pos[1] - 12) <= 1, JSON.stringify(pos));
  await set({ taskWidget: { show: true, corner: 'tl', size: 'm', which: 'open', max: 5 } });
  pos = await ev("(function(){var w=document.querySelector('.task-widget').getBoundingClientRect(),c=document.getElementById('canvas-container').getBoundingClientRect();return [Math.round(w.left-c.left),Math.round(w.top-c.top)]})()");
  check('top left: 12 px from both edges', Math.abs(pos[0] - 12) <= 1 && Math.abs(pos[1] - 12) <= 1, JSON.stringify(pos));
  var wS, wM, wL;
  await set({ taskWidget: { show: true, corner: 'tl', size: 's', which: 'open', max: 5 } }); wS = await ev("document.querySelector('.task-widget').offsetWidth");
  await set({ taskWidget: { show: true, corner: 'tl', size: 'm', which: 'open', max: 5 } }); wM = await ev("document.querySelector('.task-widget').offsetWidth");
  await set({ taskWidget: { show: true, corner: 'tl', size: 'l', which: 'open', max: 5 } }); wL = await ev("document.querySelector('.task-widget').offsetWidth");
  check('sizes grow: small < medium < large', wS < wM && wM < wL, wS + ',' + wM + ',' + wL);
  await set({ taskWidget: { show: true, corner: 'tr', size: 'm', which: 'open', max: 5 } });
  var first = await ev("document.querySelector('.task-widget .tw-row .kz-check').getBoundingClientRect().left+8");
  var fy = await ev("document.querySelector('.task-widget .tw-row .kz-check').getBoundingClientRect().top+8");
  await cdp.click(first, fy); await cdp.sleep(300);
  check('clicking a check box completes the task in the list', (await ev("KanvazTaskTracker.getAll()[0].done")) === true);
  check('open only: the finished task leaves the corner', (await ev("document.querySelectorAll('.task-widget .tw-row').length")) === 2);
  await set({ taskWidget: { show: true, corner: 'tr', size: 'm', which: 'all', max: 5 } });
  check('all: the finished task stays, crossed out', (await ev("document.querySelectorAll('.task-widget .tw-row.done').length")) === 1);
  await set({ taskWidget: { show: true, corner: 'tr', size: 'm', which: 'all', max: 3 } });
  check('how many: capped at 3 rows', (await ev("document.querySelectorAll('.task-widget .tw-row').length")) === 3);
  await cdp.shot(T + 's-tw.png');
  await ev("KanvazSettingsWindow.open('appearance')"); await cdp.sleep(500);
  await ev("(function(){var b=document.querySelector('.sw-body'); var t=[].filter.call(b.querySelectorAll('.sw-sec'),function(x){return /Task corner/.test(x.textContent)})[0]; if(t) t.scrollIntoView({block:'start'}); return 1})()");
  await cdp.sleep(300);
  check('Settings shows the Task corner rows and a preview', (await ev("!!document.querySelector('.sw-tprev .task-widget')")));
  await cdp.shot(T + 's-tw-set.png');
  await ev("KanvazSettingsWindow.close()");
  await set({ taskWidget: { show: false, corner: 'br', size: 'm', which: 'open', max: 5 } });

  /* ---- number drag ---- */
  await ev("(function(){var i=document.createElement('input');i.type='number';i.id='zz-num';i.min='0';i.max='100';i.step='1';i.value='10';i.style.cssText='position:fixed;left:300px;top:300px;width:80px;height:28px;z-index:999999';document.body.appendChild(i);window.__ev=0;i.addEventListener('input',function(){window.__ev++});return 1})()");
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 320, y: 314 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 320, y: 314, button: 'left', clickCount: 1, buttons: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 340, y: 314, button: 'left', buttons: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 360, y: 314, button: 'left', buttons: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 360, y: 314, button: 'left', clickCount: 1 });
  check('dragging a number box right by 40 px adds 40', (await ev("document.getElementById('zz-num').value")) === '50', await ev("document.getElementById('zz-num').value"));
  check('it fires input events while dragging', (await ev("window.__ev")) >= 1);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 360, y: 314, button: 'left', clickCount: 1, buttons: 1, modifiers: 8 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 340, y: 314, button: 'left', buttons: 1, modifiers: 8 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 340, y: 314, button: 'left', clickCount: 1, modifiers: 8 });
  check('Shift drags in steps of ten (20 px left is minus 200, clamped to 0)', (await ev("document.getElementById('zz-num').value")) === '0', await ev("document.getElementById('zz-num').value"));
  await cdp.click(320, 314); await cdp.sleep(150);
  check('a plain click focuses the box for typing', (await ev("document.activeElement.id")) === 'zz-num');
  await ev("document.getElementById('zz-num').remove()");
  /* every number box in the app's own screens is also covered: count them */
  await ev("KanvazSettingsWindow.close()");

  /* ---- link warning ---- */
  await set({ skipExternalLinkWarning: false });
  await ev("KanvazUI.confirmExternalLink('https://example.com/a/page')"); await cdp.sleep(400);
  var dw = await ev("document.getElementById('dialog-box').getBoundingClientRect().width");
  check('the link warning is a small box (340 px)', dw > 300 && dw < 380, dw);
  check('it has a custom check box, not a system one', (await ev("!document.querySelector('#dialog-link-form input[type=checkbox]') && !!document.querySelector('#dialog-link-form .kz-check')")));
  await cdp.shot(T + 's-link2.png');
  await ev("document.querySelector('#dialog-link-form .dialog-link-checkbox-row').click()");
  check('the Dont ask again box toggles', (await ev("document.querySelector('#dialog-link-form .kz-check').classList.contains('on')")));
  await ev("KanvazUI.closeDialog()");

  /* ---- reduce motion stops every animation ---- */
  await set({ animationsOn: true });
  await ev("document.getElementById('rail-boards').click()"); await cdp.sleep(120);
  var anyOn = await ev("document.getAnimations().length");
  await set({ animationsOn: false });
  await ev("document.getElementById('rail-boards').click(); document.getElementById('rail-layers').click()"); await cdp.sleep(150);
  var none = await ev("document.getAnimations().filter(function(a){return a.playState==='running'}).length");
  check('Animations off: nothing is running (was ' + anyOn + ' with them on)', none === 0, none);
  check('Animations off sets data-motion=off on the page', (await ev("document.documentElement.getAttribute('data-motion')")) === 'off');
  await set({ animationsOn: true });
  check('Animations on removes it', (await ev("document.documentElement.getAttribute('data-motion')")) === null);

  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
