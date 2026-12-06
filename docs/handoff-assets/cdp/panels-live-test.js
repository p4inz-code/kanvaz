/* Panel tab strip, Layers rows and the quit dialog. Run: CDP_PORT=9334 node run.js panels-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0, T = 'C:/Users/Admin/AppData/Local/Temp/';
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();KanvazCards.clearAll();return 1})()");
  await ev("KanvazBoards.useTemplate({id:'mood-board',name:'Mood Board'})"); await cdp.sleep(1200);
  var ids = await ev("Object.keys(KanvazCards.getAll())"); await ev("KanvazCards.selectCard(" + JSON.stringify(ids[ids.length - 1]) + ")");
  await ev("KanvazSidePanel.showSection('properties')"); await cdp.sleep(700);
  check('the tab strip shows beside Properties with three tabs', await ev("(function(){var t=document.getElementById('bp-tabs');return !!t&&getComputedStyle(t).display!=='none'&&t.querySelectorAll('.bp-tab').length===3})()"));
  check('the Card tab is the active one', await ev("document.querySelector('#bp-tabs .bp-tab.on').getAttribute('data-sec')==='properties'"));
  await ev("document.querySelector('#bp-tabs .bp-tab[data-sec=layers]').click()"); await cdp.sleep(600);
  check('the Layers tab switches the panel to Layers', await ev("KanvazSidePanel.isSectionOpen('layers') && document.querySelector('#bp-tabs .bp-tab.on').getAttribute('data-sec')==='layers'"));
  check('the strip is still there after Layers draws itself', await ev("getComputedStyle(document.getElementById('bp-tabs')).display!=='none'"));
  await cdp.shot(T + 's-layers.png');
  await ev("document.querySelector('#bp-tabs .bp-tab[data-sec=tasks]').click()"); await cdp.sleep(600);
  check('the Tasks tab switches to Tasks', await ev("KanvazSidePanel.isSectionOpen('tasks')"));
  await ev("KanvazTaskTracker.addTask('Check the strip survives a redraw')"); await cdp.sleep(300);
  check('adding a task redraws the panel and the strip stays', await ev("getComputedStyle(document.getElementById('bp-tabs')).display!=='none' && document.querySelectorAll('#bp-tabs .bp-tab').length===3"));
  await ev("KanvazSidePanel.showSection('boards')"); await cdp.sleep(400);
  check('Boards has no tab strip', await ev("getComputedStyle(document.getElementById('bp-tabs')).display==='none'"));
  await ev("KanvazSidePanel.close()"); await cdp.sleep(400);
  check('a closed panel hides the strip', await ev("getComputedStyle(document.getElementById('bp-tabs')).display==='none'"));
  /* quit dialog */
  await ev("KanvazApp.markDirty()"); 
  await ev("KanvazApp.handleCloseRequest ? KanvazApp.handleCloseRequest() : 0"); await cdp.sleep(500);
  var q = await ev("(function(){var t=document.getElementById('dialog-title'),m=document.getElementById('dialog-message'),b=document.getElementById('dialog-btns'),box=document.getElementById('dialog-box'),cs=getComputedStyle(box);return JSON.stringify({vis:document.getElementById('dialog-overlay').classList.contains('visible'),title:t.textContent,msg:m.textContent,btns:[].map.call(b.querySelectorAll('button'),function(x){return x.textContent}),corner:cs.borderTopLeftRadius,shadow:cs.boxShadow!=='none'})})()");
  console.log('quit dialog', q);
  var qq = JSON.parse(q);
  check('the quit window opens', qq.vis === true);
  check('it asks in plain words', qq.title === 'Save your changes?' && /not saved yet/.test(qq.msg));
  check('with Save, Dont save and Cancel', qq.btns.join('|') === "Save|Don't save|Cancel", qq.btns.join('|'));
  check('in the island shape with a shadow', qq.corner === '0px' && qq.shadow === true, q);
  await cdp.shot(T + 's-quit.png');
  await ev("KanvazUI.closeDialog()");
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
