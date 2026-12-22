/* 9.9.16: the Boards page. Run on a fresh profile: CDP_PORT=9390 node run.js boards-page-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();document.body.classList.remove('home-open');return 1})()");
  await ev("KanvazCards.clearAll(); KanvazCards.createNote(300,200); KanvazCards.createNote(600,300); 1");
  await ev("KanvazBoards.newBoard(true,'Second board'); 1"); await cdp.sleep(600);
  await ev("KanvazBoards.newBoard(true,'Alpha board'); KanvazCards.createNote(200,200); 1"); await cdp.sleep(600);
  var info = JSON.parse(await ev("JSON.stringify(KanvazBoards.listBoardsInfo())"));
  check('three boards exist', info.length === 3, info.length);
  await ev("(function(){var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.title==='Open the Boards page'})[0];if(!b){KanvazSidePanel.showSection('boards')}return 1})()"); await cdp.sleep(500);
  await ev("[].filter.call(document.querySelectorAll('button'),function(x){return x.title==='Open the Boards page'})[0].click(); 1"); await cdp.sleep(800);
  check('the All button in the Boards panel opens the page', await ev("KanvazBoardsWindow.isOpen() && !!document.querySelector('.bw-win[role=dialog]')"));
  check('one row per board', (await ev("document.querySelectorAll('.bw-row').length")) === 3);
  var meta = await ev("[].map.call(document.querySelectorAll('.bw-t small'),function(e){return e.textContent}).join('|')");
  check('real card counts and the open board is marked', /open now/.test(meta) && /1 card, open now/.test(meta), meta);
  check('the board with cards has a picture', (await ev("[].filter.call(document.querySelectorAll('.bw-th'),function(t){return t.querySelectorAll('rect').length>0}).length")) >= 2);
  check('the open board row is marked as current', (await ev("document.querySelectorAll('.bw-row.on').length")) === 1);

  /* search and sort */
  await ev("(function(){var i=document.querySelector('.bw-win .sw-search input');i.value='alpha';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await cdp.sleep(200);
  check('search narrows to one board', (await ev("document.querySelectorAll('.bw-row').length")) === 1);
  await ev("(function(){var i=document.querySelector('.bw-win .sw-search input');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()"); await cdp.sleep(200);
  await ev("[].filter.call(document.querySelectorAll('.bw-win .sw-seg button'),function(b){return b.textContent==='By name'})[0].click(); 1"); await cdp.sleep(200);
  var names = await ev("[].map.call(document.querySelectorAll('.bw-name'),function(e){return e.textContent}).join('|')");
  var sorted = names.split('|').slice().sort(function(a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; }).join('|');
  check('By name sorts the list', names === sorted, names);

  /* rename in place */
  await ev("[].filter.call(document.querySelectorAll('.bw-row'),function(r){return /Second board/.test(r.textContent)})[0].querySelector('.bw-act .tw-btn').click(); 1"); await cdp.sleep(300);
  check('Rename turns the name into a box', await ev("!!document.querySelector('.bw-t input')"));
  await ev("(function(){var i=document.querySelector('.bw-t input');i.value='Renamed one';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));return 1})()"); await cdp.sleep(400);
  var after = JSON.parse(await ev("JSON.stringify(KanvazBoards.listBoardsInfo().map(function(b){return b.name}))"));
  check('the new name is saved on the board', after.indexOf('Renamed one') > -1, after.join('|'));

  /* switch by clicking a row */
  await ev("[].filter.call(document.querySelectorAll('.bw-row'),function(r){return /Renamed one/.test(r.textContent)})[0].querySelector('.bw-open').click(); 1"); await cdp.sleep(1500);
  check('clicking a row switches to that board and closes the page', (await ev("KanvazBoards.listBoardsInfo().filter(function(b){return b.active})[0].name")) === 'Renamed one' && !(await ev("KanvazBoardsWindow.isOpen()")));

  /* delete asks first */
  await ev("KanvazBoardsWindow.open(); 1"); await cdp.sleep(500);
  await ev("[].filter.call(document.querySelectorAll('.bw-row'),function(r){return /Alpha board/.test(r.textContent)})[0].querySelector('.tw-bad').click(); 1"); await cdp.sleep(600);
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); 1"); await cdp.sleep(500);
  check('Escape closes the question first and leaves the page open', (await ev("KanvazBoardsWindow.isOpen()")) && !(await ev("!!document.querySelector('#dialog-overlay.visible')")));
  await ev("[].filter.call(document.querySelectorAll('.bw-row'),function(r){return /Alpha board/.test(r.textContent)})[0].querySelector('.tw-bad').click(); 1"); await cdp.sleep(600);
  check('Delete asks before removing', (await ev("KanvazBoards.listBoardsInfo().length")) === 3 && (await ev("!!document.querySelector('#dialog-box, .dialog-box, [role=dialog][aria-modal=true]')")));
  await ev("(function(){var b=[].filter.call(document.querySelectorAll('#dialog-box button, [aria-modal=true] button'),function(x){return /^Delete/.test(x.textContent)})[0];if(b)b.click();return 1})()"); await cdp.sleep(900);
  check('confirming deletes it', (await ev("KanvazBoards.listBoardsInfo().length")) === 2);
  check('the page drops the deleted row by itself', (await ev("document.querySelectorAll('.bw-row').length")) === 2);
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); 1"); await cdp.sleep(300);

  /* New board, and the page stays in the window in every theme with readable button */
  await ev("KanvazBoardsWindow.open(); 1"); await cdp.sleep(400);
  await ev("[].filter.call(document.querySelectorAll('.bw-win .tw-foot .tw-btn'),function(b){return b.textContent==='New board'})[0].click(); 1"); await cdp.sleep(1000);
  check('New board adds a board and closes the page', (await ev("KanvazBoards.listBoardsInfo().length")) === 3 && !(await ev("KanvazBoardsWindow.isOpen()")));
  function lum(c) { var a = c.map(function(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  var modes = [['dark', false], ['light', false], ['dark', true], ['light', true]];
  for (var m = 0; m < modes.length; m++) {
    await ev("KanvazUI_Extended.updateSettings({theme:'" + modes[m][0] + "',highContrast:" + modes[m][1] + "}); KanvazBoardsWindow.open(); 1"); await cdp.sleep(1200);
    var c = JSON.parse(await ev("(function(){function p(s){return s.match(/[\\d.]+/g).slice(0,3).map(Number)}var b=document.querySelector('.bw-win .tw-go'),cs=getComputedStyle(b),r=document.querySelector('.bw-win').getBoundingClientRect();return JSON.stringify({fg:p(cs.color),bg:p(cs.backgroundColor),fits:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})})()"));
    var l1 = lum(c.fg), l2 = lum(c.bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    check('New board button AA in ' + modes[m].join(' hc='), ratio >= 4.5, ratio.toFixed(2));
    check('page fits in ' + modes[m].join(' hc='), c.fits);
    await ev("KanvazBoardsWindow.close(); 1");
  }
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false}); KanvazBoardsWindow.open(); 1"); await cdp.sleep(1200);
  var png = await cdp.send('Page.captureScreenshot', { format: 'png' });
  require('fs').writeFileSync('F:/OBL/Kanvaz/docs/handoff-assets/boards-page.png', Buffer.from(png.data, 'base64'));
  await ev("KanvazBoardsWindow.close(); 1");
  console.log('pass', pass, 'fail', fail);
};
