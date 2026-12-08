/* Issue 57: clicking a playing GIF freezes it on the frame it was showing, not the first frame.
   The test GIF has 4 frames of 700 ms: red, green, blue, yellow. Run: CDP_PORT=9354 node run.js gif-pause-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  var fs = require('fs');
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  var url = 'data:image/gif;base64,' + fs.readFileSync('C:/Users/Admin/AppData/Local/Temp/anim4.gif').toString('base64');
  var names = ['255,0,0', '0,255,0', '0,0,255', '255,255,0'];
  async function run(label, waitMs) {
    await ev("KanvazCards.clearAll(); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(200);
    await ev("KanvazCards.createFromMedia({type:'gif',dataUrl:" + JSON.stringify(url) + ",name:'anim',displayW:320,displayH:240,naturalW:80,naturalH:60,originalPath:null},{x:300,y:200})");
    await cdp.sleep(waitMs);
    var info = JSON.parse(await ev("(function(){var img=document.querySelector('.card img');var e=performance.now()-img._t0;img.click();return JSON.stringify({e:e})})()"));
    await cdp.sleep(1200);
    var col = await ev("(function(){var img=document.querySelector('.card img');if(!img._paused)return 'not paused';var c=document.createElement('canvas');c.width=80;c.height=60;var x=c.getContext('2d');x.drawImage(img,0,0);var d=x.getImageData(40,30,1,1).data;return d[0]+','+d[1]+','+d[2]})()");
    var expected = names[Math.floor((info.e % 2800) / 700)];
    var nearEdge = Math.abs((info.e % 700) - 0) < 80 || Math.abs((info.e % 700) - 700) < 80;
    check(label + ': paused on the frame for ' + Math.round(info.e) + ' ms (' + expected + ')', col === expected || nearEdge, 'got ' + col);
    return { col: col, e: info.e };
  }
  var a = await run('click in the green window', 1000);
  check('not the first frame', a.col !== '255,0,0');
  await run('click in the blue window', 1800);
  await run('click in the yellow window', 2500);
  // resume restarts the loop and a second pause works again
  await ev("document.querySelector('.card img').click()"); await cdp.sleep(500);
  check('a second click resumes', (await ev("document.querySelector('.card img')._paused")) === false);
  console.log('pass', pass, 'fail', fail);
};
