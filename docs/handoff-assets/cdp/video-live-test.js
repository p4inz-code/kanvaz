/* A real MP4 dropped onto the board. Run: CDP_PORT=9339 node run.js video-live-test.js <path via VIDEO env> */
module.exports = async function(cdp) {
  var f = process.env.VIDEO || 'F:/converter AI/READY/blast6.mp4';
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();return 1})()");
  var before = await ev("document.querySelectorAll('.card').length");
  await ev("KanvazApp.handleDroppedFiles([{path:" + JSON.stringify(f) + ",name:'clip.mp4'}],{x:200,y:200}); 1"); await cdp.sleep(6000);
  check('the video makes one card', (await ev("document.querySelectorAll('.card').length")) - before === 1);
  var v = await ev("(function(){var e=document.querySelector('.card video');return e?{ready:e.readyState,w:e.videoWidth,h:e.videoHeight,dur:Math.round(e.duration)}:null})()");
  check('it is a real video element that loaded', v && v.ready >= 1 && v.w > 0, JSON.stringify(v));
  await cdp.shot('C:/Users/Admin/AppData/Local/Temp/video-card.png');
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed ' + JSON.stringify(v));
  return { pass: pass, fail: fail };
};
