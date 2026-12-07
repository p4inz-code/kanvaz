/* A PSD and an EXR dropped onto the board. Run: CDP_PORT=9339 node run.js psd-exr-live-test.js (make the files with make-sample-psd-exr.py) */
module.exports = async function(cdp) {
  var dir = 'C:/Users/Admin/AppData/Local/Temp/kzpur/fmt/';
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();return 1})()");
  var names = ['sample.psd', 'sample.exr'];
  for (var i = 0; i < names.length; i++) {
    var before = await ev("document.querySelectorAll('.card').length");
    await ev("KanvazApp.handleDroppedFiles([{path:" + JSON.stringify(dir + names[i]) + ",name:'" + names[i] + "'}],{x:" + (200 + i * 380) + ",y:200}); 1"); await cdp.sleep(3500);
    var after = await ev("document.querySelectorAll('.card').length");
    check(names[i] + ' makes one card', after - before === 1, before + ' -> ' + after);
    var info = await ev("(function(){var c=[].slice.call(document.querySelectorAll('.card')).pop();var im=c&&c.querySelector('img');return {img:!!im,w:im?im.naturalWidth:0,text:c?c.textContent.trim().slice(0,40):''}})()");
    console.log(names[i], JSON.stringify(info));
  }
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/psd-exr.png');
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
