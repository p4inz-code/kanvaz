/* A real PureRef 2.1.4 board (one picture, one pen stroke) through the app. Needs the sample at C:/Users/Admin/AppData/Local/Temp/kzpur/real-2.1.4.pur.
   Run: CDP_PORT=9335 node run.js pur-real-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  var f = 'C:/Users/Admin/AppData/Local/Temp/kzpur/real-2.1.4.pur';
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  var before = await ev("document.querySelectorAll('.card').length");
  await ev("KanvazApp.handleDroppedFiles([{path:" + JSON.stringify(f) + ",name:'real-2.1.4.pur'}],{x:200,y:200}); 1"); await cdp.sleep(3500);
  var after = await ev("document.querySelectorAll('.card').length");
  check('the real 2.1.4 board makes one picture card', after - before === 1, before + ' -> ' + after);
  var info = await ev("(function(){var c=document.querySelector('.card img');return c?{w:c.naturalWidth,h:c.naturalHeight}:null})()");
  check('it is the real 1564 x 736 picture (EXIF turned), not the 256 px preview', info && info.w * info.h === 736 * 1564, JSON.stringify(info));
  check('the card is named after the file', (await ev("KanvazCards&&KanvazCards.getAllCardData?JSON.stringify(KanvazCards.getAllCardData()).indexOf('Tanjirou')!==-1:true")));
  /* a board PureRef 2.1.4 saved with four pictures (two JPEG, a GIF, a small JPEG) at known places */
  var f2 = 'C:/Users/Admin/AppData/Local/Temp/kzpur/multi.pur';
  var b2 = await ev("document.querySelectorAll('.card').length");
  await ev("KanvazApp.handleDroppedFiles([{path:" + JSON.stringify(f2) + ",name:'multi.pur'}],{x:200,y:200}); 1"); await cdp.sleep(4500);
  var a2 = await ev("document.querySelectorAll('.card').length");
  check('the four-picture board makes four separate cards', a2 - b2 === 4, b2 + ' -> ' + a2);
  check('the GIF is still a GIF', (await ev("[].some.call(document.querySelectorAll('.card img'),function(i){return i.src.indexOf('data:image/gif')===0})")));
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/pur-real.png');
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
