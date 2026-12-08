/* Issue 58: with the title bar removed, the ? menu must open fully on screen. Run: CDP_PORT=9354 node run.js help-menu-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  async function probe(label) {
    await ev("document.getElementById('btn-help').click()"); await cdp.sleep(400);
    var r = JSON.parse(await ev("(function(){var m=[].filter.call(document.body.children,function(n){return n.style&&n.style.position==='fixed'&&n.style.zIndex==='99998'})[0];if(!m)return 'null';var b=m.getBoundingClientRect();return JSON.stringify({l:b.left,t:b.top,r:b.right,b:b.bottom,w:innerWidth,h:innerHeight})})()"));
    check(label + ': the menu opens', !!r);
    if (r) check(label + ': the menu is fully on screen', r.l >= 0 && r.t >= 0 && r.r <= r.w && r.b <= r.h, JSON.stringify(r));
    await ev("document.getElementById('btn-help').click()"); await cdp.sleep(200);
  }
  await probe('title bar shown');
  await ev("KanvazUI_Extended.updateSettings({titleBarRemoved:true}); 1"); await cdp.sleep(900);
  check('the title bar is removed', await ev("document.body.classList.contains('titlebar-removed')"));
  await probe('title bar removed');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 520, deviceScaleFactor: 1, mobile: false }); await cdp.sleep(500);
  await probe('title bar removed, small window');
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await ev("KanvazUI_Extended.updateSettings({titleBarRemoved:false}); 1");
  console.log('pass', pass, 'fail', fail);
};
