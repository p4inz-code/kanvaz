/* #69: Export board is a right-click wheel action. The real save window is the system's, so the export call is stubbed and the call is checked. */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  var has = await ev("KanvazRadial.LIB.filter(function(a){return a.id==='exportBoard'&&a.board===true&&a.label==='Export board'&&a.icon==='download'}).length");
  check('the wheel library has Export board as a board action', has === 1, has);
  await ev("KanvazCards.clearAll(); KanvazCards.createNote(300,200); window.__calls=[]; window.__orig=KanvazCards.exportAsImage; KanvazCards.exportAsImage=function(ids,fmt,o){window.__calls.push([ids.length,fmt,o&&o.scale,!!(o&&o.transparent)])}; 1");
  await ev("KanvazRadial.LIB.filter(function(a){return a.id==='exportBoard'})[0].run(); 1"); await cdp.sleep(500);
  check('the wheel action opens the Export window', await ev("KanvazExportWindow.isOpen() && !!document.querySelector('.xw-win[role=dialog]')"));
  var size1 = await ev("document.querySelector('.xw-size').textContent");
  check('it shows the real pixel size', /^\d+ × \d+ px$/.test(size1), size1);
  await ev("(function(){var n=document.getElementById('xw-scale');n.value='2';n.dispatchEvent(new Event('change',{bubbles:true}));return 1})()"); await cdp.sleep(200);
  var size2 = await ev("document.querySelector('.xw-size').textContent");
  var a = size1.match(/(\d+) × (\d+)/), b = size2.match(/(\d+) × (\d+)/);
  check('2x doubles the size', a && b && Math.abs(b[1] - 2 * a[1]) <= 1 && Math.abs(b[2] - 2 * a[2]) <= 1, size1 + ' -> ' + size2);
  await ev("[].filter.call(document.querySelectorAll('.xw-seg button'),function(x){return x.textContent==='WebP'})[0].click(); 1"); await cdp.sleep(100);
  await ev("document.querySelector('.xw-bg .sw-switch').click(); 1"); await cdp.sleep(100);
  await ev("[].filter.call(document.querySelectorAll('.xw-win .tw-go'),function(x){return x.textContent==='Export'})[0].click(); 1"); await cdp.sleep(300);
  check('Export sends the choices and closes the window', JSON.stringify(await ev("window.__calls")) === '[[1,"webp",2,true]]' && !(await ev("KanvazExportWindow.isOpen()")), JSON.stringify(await ev("window.__calls")));
  await ev("KanvazExportWindow.open(); 1"); await cdp.sleep(300);
  await ev("[].filter.call(document.querySelectorAll('.xw-seg button'),function(x){return x.textContent==='JPEG'})[0].click(); 1"); await cdp.sleep(100);
  check('JPEG says why the background switch is locked', /no transparency/.test(await ev("document.querySelector('.xw-note').textContent")) && (await ev("document.querySelector('.xw-bg .sw-switch').disabled")));
  check('Selection is off when nothing is selected', await ev("[].filter.call(document.querySelectorAll('.xw-seg button'),function(x){return x.textContent==='Selection'})[0].disabled"));
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})); 1"); await cdp.sleep(200);
  check('Escape closes it', !(await ev("KanvazExportWindow.isOpen()")));
  await ev("KanvazCards.clearAll(); KanvazRadial.LIB.filter(function(a){return a.id==='exportBoard'})[0].run(); 1"); await cdp.sleep(300);
  check('an empty board opens nothing', !(await ev("KanvazExportWindow.isOpen()")));
  await ev("KanvazCards.exportAsImage=window.__orig; 1");
  console.log('pass', pass, 'fail', fail);
};
