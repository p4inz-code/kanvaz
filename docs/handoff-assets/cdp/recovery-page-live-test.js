/* 9.9.16: the Welcome back window. Run on a fresh profile: CDP_PORT=9390 node run.js recovery-page-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();document.body.classList.remove('home-open');return 1})()");
  await ev("KanvazCards.clearAll(); 1");
  var backup = { boards: [
    { id: 'b1', name: 'Dusk concept', cards: [{ id: 'c1', type: 'text', x: 20, y: 20, w: 200, h: 120, text: 'one' }, { id: 'c2', type: 'text', x: 260, y: 60, w: 180, h: 100, text: 'two' }, { id: 'c3', type: 'text', x: 60, y: 200, w: 160, h: 90, text: 'three' }] },
    { id: 'b2', name: 'Lighting', cards: [{ id: 'c4', type: 'text', x: 10, y: 10, w: 220, h: 140, text: 'four' }] }
  ] };
  async function seed() { await ev("KanvazBridge.writeRecovery(" + JSON.stringify(JSON.stringify(backup)) + ").then(function(){return 1})"); }

  await seed(); await ev("KanvazApp.showRecoveryDialog(); 1"); await cdp.sleep(1200);
  check('the window opens as a dialog titled Welcome back', await ev("!!document.querySelector('.rw-win[role=dialog][aria-label=\"Welcome back\"]')"));
  check('one row per recovered board', (await ev("document.querySelectorAll('.rw-row').length")) === 2);
  var meta = await ev("[].map.call(document.querySelectorAll('.rw-row'),function(r){return r.textContent}).join('|')");
  check('names and real card counts', /Dusk concept3 cards/.test(meta) && /Lighting1 card/.test(meta), meta);
  check('each board has a picture of its cards', (await ev("[].filter.call(document.querySelectorAll('.rw-row .bw-th'),function(t){return t.querySelectorAll('rect').length>0}).length")) === 2);
  check('it says when the backup was written', /saved/.test(await ev("document.querySelector('.rw-lead').textContent")), await ev("document.querySelector('.rw-lead').textContent"));
  check('Restore is the focused button', await ev("document.activeElement && document.activeElement.textContent==='Restore'"));

  /* Escape keeps the backup */
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); 1"); await cdp.sleep(300);
  check('Escape closes it', !(await ev("KanvazRecoveryWindow.isOpen()")));
  check('and the backup is still there', (await ev("KanvazBridge.readRecovery().then(function(r){return !!(r&&r.ok&&r.data)})")) === true);

  /* Discard needs two presses */
  await ev("KanvazApp.showRecoveryDialog(); 1"); await cdp.sleep(1000);
  await ev("document.querySelector('.rw-win .tw-bad').click(); 1"); await cdp.sleep(300);
  check('the first Discard press only asks again', (await ev("KanvazRecoveryWindow.isOpen()")) && /for good/.test(await ev("document.querySelector('.rw-win .tw-bad').textContent")));
  check('and the backup is untouched', (await ev("KanvazBridge.readRecovery().then(function(r){return !!(r&&r.ok&&r.data)})")) === true);
  await ev("document.querySelector('.rw-win .tw-bad').click(); 1"); await cdp.sleep(800);
  check('the second press closes it and deletes the backup', !(await ev("KanvazRecoveryWindow.isOpen()")) && (await ev("KanvazBridge.readRecovery().then(function(r){return !!(r&&r.ok&&r.data)})")) === false);

  /* Restore loads the boards */
  await seed(); await ev("KanvazApp.showRecoveryDialog(); 1"); await cdp.sleep(1000);
  await ev("document.querySelector('.rw-win .tw-go').click(); 1"); await cdp.sleep(2000);
  var names = JSON.parse(await ev("JSON.stringify(KanvazBoards.listBoardsInfo().map(function(b){return b.name+':'+b.cardCount}))"));
  check('Restore brings back both boards with their cards', names.join('|') === 'Dusk concept:3|Lighting:1', names.join('|'));
  check('and clears the backup', (await ev("KanvazBridge.readRecovery().then(function(r){return !!(r&&r.ok&&r.data)})")) === false);
  check('nothing to recover means no window', await (async function() { await ev("KanvazApp.showRecoveryDialog(); 1"); await cdp.sleep(600); return !(await ev("KanvazRecoveryWindow.isOpen()")); })());

  /* readable and inside the window in every theme */
  function lum(c) { var a = c.map(function(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  var modes = [['dark', false], ['light', false], ['dark', true], ['light', true]];
  for (var m = 0; m < modes.length; m++) {
    await ev("KanvazUI_Extended.updateSettings({theme:'" + modes[m][0] + "',highContrast:" + modes[m][1] + "}); 1"); await seed(); await ev("KanvazApp.showRecoveryDialog(); 1"); await cdp.sleep(1200);
    var c = JSON.parse(await ev("(function(){function p(s){return s.match(/[\\d.]+/g).slice(0,3).map(Number)}var b=document.querySelector('.rw-win .tw-go'),cs=getComputedStyle(b),r=document.querySelector('.rw-win').getBoundingClientRect();return JSON.stringify({fg:p(cs.color),bg:p(cs.backgroundColor),fits:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})})()"));
    var l1 = lum(c.fg), l2 = lum(c.bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    check('Restore passes AA in ' + modes[m].join(' hc='), ratio >= 4.5, ratio.toFixed(2));
    check('window fits in ' + modes[m].join(' hc='), c.fits);
    if (m === 0) { var png = await cdp.send('Page.captureScreenshot', { format: 'png' }); require('fs').writeFileSync('F:/OBL/Kanvaz/docs/handoff-assets/recovery-page.png', Buffer.from(png.data, 'base64')); }
    await ev("KanvazRecoveryWindow.close(); 1");
  }
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false}); KanvazBridge.clearRecovery(); 1");
  console.log('pass', pass, 'fail', fail);
};
