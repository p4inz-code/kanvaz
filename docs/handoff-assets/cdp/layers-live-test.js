/* Layer order: things that open from a dialog or a window must be drawn above it. Run: CDP_PORT=9343 node run.js layers-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()"); await cdp.sleep(300);
  await ev("KanvazUI_Extended.updateSettings({taskWidget:{show:false}})");
  /* 'above' compares the stacking numbers of the popup and of what opened it, and checks the popup is on screen */
  var above = "(function(sel,hostSel){var all=document.querySelectorAll(sel);var e=all[all.length-1];if(!e)return 'missing';var h=document.querySelector(hostSel);var z=parseInt(getComputedStyle(e).zIndex,10),hz=parseInt(getComputedStyle(h).zIndex,10);var r=e.getBoundingClientRect();var on=r.width>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;return z>hz&&on?'ok':'z '+z+' vs '+hz+', on screen '+on})";

  /* the Link a card picker: its drop-down list must be above the dialog */
  await ev("KanvazCards.createNote(100,100); 1"); await cdp.sleep(400);
  await ev("KanvazTaskTracker.addTask('Check the layers'); document.getElementById('rail-tasks').click(); 1"); await cdp.sleep(700);
  await ev("var b=[].filter.call(document.querySelectorAll('#side-panel-content button'),function(x){return /Link a card/.test(x.textContent)})[0];b&&b.click();1"); await cdp.sleep(600);
  check('the Link a card dialog opens', await ev("document.getElementById('dialog-overlay').classList.contains('visible')"));
  await ev("document.querySelector('#dialog-export-form .kz-dd').click()"); await cdp.sleep(400);
  check('its drop-down list is above the dialog', (await ev(above + "('.kz-dd-list','#dialog-overlay')")) === 'ok', await ev(above + "('.kz-dd-list','#dialog-overlay')"));
  await cdp.key('Escape', 'Escape'); await ev("document.getElementById('dialog-overlay').classList.remove('visible');1"); await cdp.sleep(300);

  /* the Export dialog */
  var ids = await ev("Object.keys(KanvazCards.getAll())");
  await ev("KanvazUI.showExportPicker(" + JSON.stringify([ids[0]]) + ")"); await cdp.sleep(600);
  await ev("document.querySelector('#dialog-export-form .kz-dd').click()"); await cdp.sleep(400);
  check('the Export format list is above the dialog', (await ev(above + "('.kz-dd-list','#dialog-overlay')")) === 'ok', await ev(above + "('.kz-dd-list','#dialog-overlay')"));
  await cdp.key('Escape', 'Escape'); await ev("KanvazUI.closeDialog&&KanvazUI.closeDialog();1"); await cdp.sleep(300);

  /* a toast while a dialog is open */
  await ev("KanvazUI.showDialog('Test','A dialog',[{label:'Close',cls:'',action:function(){}}])"); await cdp.sleep(400);
  await ev("KanvazUI.toast('A toast over the dialog','success')"); await cdp.sleep(500);
  check('a toast is drawn above an open dialog', (await ev(above + "('#toast-container','#dialog-overlay')")) === 'ok', await ev(above + "('#toast-container','#dialog-overlay')"));
  await ev("KanvazUI.closeDialog&&KanvazUI.closeDialog();1"); await cdp.sleep(300);

  /* a drop-down list inside the Settings window */
  await ev("KanvazSettingsWindow.open('appearance')"); await cdp.sleep(900);
  var has = await ev("!!document.querySelector('.sw-win .kz-dd')");
  if (has) {
    await ev("var d=document.querySelector('.sw-win .kz-dd');d.scrollIntoView({block:'center'});d.click()"); await cdp.sleep(500);
    check('a Settings drop-down list is above the window', (await ev(above + "('.kz-dd-list','.sw-win')")) === 'ok', await ev(above + "('.kz-dd-list','.sw-win')"));
  } else console.log('note: no drop-down in the Appearance group to test');
  await cdp.key('Escape', 'Escape'); await ev("KanvazSettingsWindow.close()"); await cdp.sleep(300);

  /* the order of the stack, by number */
  var z = await ev("(function(){function zi(sel){var e=document.querySelector(sel);return e?parseInt(getComputedStyle(e).zIndex,10):null}var o={};o.dialog=zi('#dialog-overlay');o.toast=zi('#toast-container');o.tip=zi('#custom-tooltip');o.ctx=zi('#context-menu');o.island=zi('.island');o.sw=zi('.sw-win');return o})()");
  check('toasts are above dialogs', z.toast > z.dialog, JSON.stringify(z));
  check('tooltips are above dialogs', z.tip === null || z.tip > z.dialog, JSON.stringify(z));
  check('the context menu is above the island toolbar', z.ctx === null || z.ctx > z.island, JSON.stringify(z));
  check('dialogs are above the Settings window', z.sw === null || z.dialog > z.sw, JSON.stringify(z));
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
