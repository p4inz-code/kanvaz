/* #78: background colour, the new formats, the Advanced section and the side bar button, read from the real files the app builds. */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function click(sel) {
    var r = JSON.parse(await ev("(function(){var r=document.querySelector(" + JSON.stringify(sel) + ").getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()"));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    await cdp.sleep(250);
  }
  async function format(v) { await ev("(function(){var s=document.getElementById('xw-format');s.value='" + v + "';s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()"); await cdp.sleep(150); }
  function shown(id) { return ev("(function(){var e=document.getElementById('" + id + "');while(e&&!e.classList.contains('xw-row'))e=e.parentNode;return !!e&&e.offsetParent!==null})()"); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();localStorage.removeItem('kanvaz-export-prefs');return 1})()");
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); var n=KanvazCards.createNote(200,150); n.text='hello <&> \"world\"'; KanvazCards.deselectAll(); 1"); await cdp.sleep(500);

  await click('#rail-export');
  check('the side bar button opens Export', await ev("KanvazExportWindow.isOpen()"));
  check('and opens no panel section of its own', !(await ev("document.getElementById('rail-export').classList.contains('active')")));
  check('Advanced starts folded', !(await ev("document.getElementById('xw-advb').offsetParent!==null")));
  await click('#xw-advh');
  check('the arrow header unfolds it', await ev("document.getElementById('xw-advb').offsetParent!==null && document.getElementById('xw-advh').getAttribute('aria-expanded')==='true'"));
  check('PNG offers colour depth, not quality', (await shown('xw-depth-png')) && !(await shown('xw-q')));
  await format('jpeg');
  check('JPEG offers quality', await shown('xw-q'));
  check('custom number boxes and slider are ours', await ev("document.getElementById('xw-pad').classList.contains('kz-num') && getComputedStyle(document.getElementById('xw-q')).appearance==='none'"));
  await format('png');
  await click('.xw-seg [data-v=custom]');
  check('Custom shows the colour chip', await ev("getComputedStyle(document.querySelector('.xw-chip').closest('.xw-row')).visibility==='visible'"));
  await click('.xw-chip');
  check('the chip opens our picker', await ev("KanvazColorPicker.isOpen()"));
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await cdp.sleep(250);
  check('Escape closes the picker and leaves the window', !(await ev("KanvazColorPicker.isOpen()")) && (await ev("KanvazExportWindow.isOpen()")));
  await ev("KanvazExportWindow.close(); KanvazExportWindow.open(); 1"); await cdp.sleep(300);
  check('background and Advanced are remembered', await ev("document.querySelector('.xw-seg [data-v=custom]').className==='on' && document.getElementById('xw-advb').offsetParent!==null"));
  await ev("KanvazExportWindow.close(); 1");

  /* the files themselves */
  await ev("window.__f=function(fmt,o){return KanvazCards.buildExportFile(KanvazCards.getAllIds(),fmt,o||{})};" +
    "window.__img=function(u){return new Promise(function(res){var i=new Image();i.onload=function(){var c=document.createElement('canvas');c.width=i.width;c.height=i.height;var g=c.getContext('2d');g.drawImage(i,0,0);var d=g.getImageData(0,0,i.width,i.height).data;var dark=0,light=0;for(var k=0;k<d.length;k+=4){if(d[k+3]<250)continue;var y=d[k]+d[k+1]+d[k+2];if(y<120)dark++;if(y>700)light++;}res([i.width,i.height,d[0],d[1],d[2],d[3],dark,light])};i.onerror=function(){res(null)};i.src=u})};1");
  async function img(fmt, opts) { return ev("__f('" + fmt + "'," + opts + ").then(function(f){return __img(f.dataUrl)})"); }
  var red = await img('png', "{background:'#cc2200'}");
  check('custom background is painted', red && red[2] === 204 && red[3] === 34 && red[4] === 0, JSON.stringify(red));
  var white = await img('png', "{background:'#ffffff'}");
  check('text is dark on a white background', white && white[6] > 20, JSON.stringify(white));
  var black = await img('png', "{background:'#000000'}");
  check('text is light on a black background', black && black[7] > 20, JSON.stringify(black));
  await ev("document.documentElement.setAttribute('data-theme','light'); 1");
  var light = await img('png', '{}');
  check('light theme export can be read', light && light[6] > 20, JSON.stringify(light));
  await ev("document.documentElement.setAttribute('data-theme','dark'); 1");
  var base = await img('png', '{}');
  var nopad = await img('png', '{padding:0}');
  check('padding changes the size by twice its value', base && nopad && base[0] - nopad[0] === 80, JSON.stringify([base, nopad]));
  var p8 = await img('png', "{depth:8,background:'#cc2200'}");
  check('8 bit PNG decodes with the same size and colour', p8 && p8[0] === base[0] && Math.abs(p8[2] - 204) < 6, JSON.stringify(p8));
  check('and it is really 8 bit', await ev("__f('png',{depth:8}).then(function(f){var b=atob(f.dataUrl.split(',')[1]);return b.charCodeAt(25)===3})"));
  var p24 = await img('png', '{depth:24,transparent:true}');
  check('24 bit PNG is painted even when None was asked', p24 && p24[5] === 255, JSON.stringify(p24));
  var clear = await img('png', '{transparent:true}');
  check('None leaves PNG see-through', clear && clear[5] === 0, JSON.stringify(clear));
  var grey = await img('png', "{background:'#cc2200',greyscale:true}");
  check('greyscale removes colour', grey && grey[2] === grey[3] && grey[3] === grey[4], JSON.stringify(grey));
  var bmp = await img('bmp', "{background:'#cc2200'}");
  check('BMP decodes', bmp && bmp[0] === base[0] && bmp[2] === 204 && bmp[4] === 0, JSON.stringify(bmp));
  var bmp8 = await img('bmp', "{background:'#cc2200',depth:8}");
  check('8 bit BMP decodes', bmp8 && bmp8[0] === base[0] && Math.abs(bmp8[2] - 204) < 6, JSON.stringify(bmp8));
  var ico = await ev("__f('ico',{icoSizes:[16,48,256]}).then(function(f){var b=atob(f.dataUrl.split(',')[1]);return [f.dataUrl.slice(0,18),b.charCodeAt(2),b.charCodeAt(4),b.charCodeAt(6),b.charCodeAt(22),b.charCodeAt(38)]})");
  check('ICO holds the three sizes', JSON.stringify(ico) === '["data:image/x-icon;",1,3,16,48,0]', JSON.stringify(ico));
  check('the app can decode the ICO', !!(await img('ico', '{icoSizes:[32]}')));
  var svg = await ev("__f('svg',{background:'#ffffff'}).then(function(f){var t=new TextDecoder().decode(Uint8Array.from(atob(f.dataUrl.split(',')[1]),function(c){return c.charCodeAt(0)}));var d=new DOMParser().parseFromString(t,'image/svg+xml');return [d.getElementsByTagName('parsererror').length,d.getElementsByTagName('rect').length,[].map.call(d.getElementsByTagName('text'),function(x){return x.textContent}).join(' '),d.documentElement.getAttribute('width')]})");
  check('SVG parses, with shapes', svg[0] === 0 && svg[1] >= 2 && Number(svg[3]) === base[0], JSON.stringify(svg));
  check('SVG keeps the text, special characters included', /hello <&> "world"/.test(svg[2]), svg[2]);
  check('the SVG also draws as a picture', !!(await img('svg', '{}')));
  await ev("document.documentElement.removeAttribute('data-theme'); localStorage.removeItem('kanvaz-export-prefs'); KanvazCards.clearAll(); 1");
  console.log('pass', pass, 'fail', fail);
};
