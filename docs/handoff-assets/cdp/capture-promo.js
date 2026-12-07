/* Records the Kanvaz promo from the running app: real mouse and keyboard events, real pictures, captions added on top of the page.
   Run: CDP_PORT=9342 node run.js capture-promo.js   Frames go to Temp/promo-frames, then tools/render-promo.py makes the video. */
module.exports = async function(cdp) {
  var fs = require('fs');
  var OUT = 'C:/Users/Admin/AppData/Local/Temp/promo-frames/';
  try { fs.rmSync(OUT, { recursive: true, force: true }); } catch (e) { /* none */ }
  fs.mkdirSync(OUT, { recursive: true });
  async function ev(c) { return cdp.eval(c); }
  var sleep = cdp.sleep;

  /* ---- page setup ---- */
  await cdp.send('Page.reload', { ignoreCache: true }); await sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()"); await sleep(400);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 562, deviceScaleFactor: 1.92, mobile: false });
  await sleep(800);
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false,taskWidget:{show:false},contextStyle:'radial',animationsOn:true,autoHideChrome:false})");
  await ev("KanvazCards.clearAll(); KanvazSidePanel.close&&KanvazSidePanel.close(); 1");

  /* overlay layer: a cursor that follows the real pointer, a caption box, and the title and end cards */
  await ev("(function(){if(window.__promo)return 1;var css=document.createElement('style');css.textContent='" +
    "#pm-cur{position:fixed;left:0;top:0;width:24px;height:24px;z-index:2147483646;pointer-events:none;transform:translate(-200px,-200px)}" +
    "#pm-cap{position:fixed;left:34px;bottom:34px;z-index:2147483645;pointer-events:none;background:#14131c;border:1px solid #433d68;border-radius:0 8px 8px 8px;padding:12px 20px 15px;color:#f1eeff;font:500 21px Segoe UI,system-ui,sans-serif;box-shadow:0 12px 34px rgba(0,0,0,.55);clip-path:inset(0 100% 0 0);transition:clip-path .42s cubic-bezier(.2,.8,.2,1)}" +
    "#pm-cap.on{clip-path:inset(-20px -20px -20px -20px)}" +
    "#pm-cap small{display:block;font:12px Consolas,monospace;letter-spacing:.16em;color:#a495ff;text-transform:uppercase;margin-bottom:5px}" +
    "#pm-card{position:fixed;inset:0;z-index:2147483644;background:#0b0b10;background-image:linear-gradient(#171722 1px,transparent 1px),linear-gradient(90deg,#171722 1px,transparent 1px);background-size:50px 50px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#f1eeff;clip-path:inset(0 0 0 0);transition:clip-path .6s cubic-bezier(.2,.8,.2,1)}" +
    "#pm-card.off{clip-path:inset(0 0 0 100%)}#pm-card.pre{clip-path:inset(0 100% 0 0)}" +
    "#pm-card img{width:84px;height:84px;margin-bottom:22px}#pm-card h1{margin:0;font:600 96px Segoe UI,system-ui,sans-serif;letter-spacing:-.02em}" +
    "#pm-card p{margin:16px 0 0;font:20px Consolas,monospace;letter-spacing:.12em;color:#a495ff;text-transform:uppercase}#pm-card .u{margin-top:34px;font:18px Consolas,monospace;color:#8f8aa8;letter-spacing:.06em;text-transform:none}';" +
    "document.head.appendChild(css);var cur=document.createElement('div');cur.id='pm-cur';cur.innerHTML='<svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\"><path d=\"M3 2l0 17 4.6-4.2 3.2 7 3-1.4-3.2-6.9 6.4 0z\" fill=\"#fff\" stroke=\"#000\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/></svg>';document.body.appendChild(cur);" +
    "document.addEventListener('mousemove',function(e){cur.style.transform='translate('+e.clientX+'px,'+e.clientY+'px)'},true);" +
    "var cap=document.createElement('div');cap.id='pm-cap';document.body.appendChild(cap);" +
    "window.__promo={cap:function(k,t){cap.classList.remove('on');setTimeout(function(){cap.innerHTML='<small>'+k+'</small>'+t;cap.classList.add('on')},120)},capOff:function(){cap.classList.remove('on')}," +
    "card:function(a,b,c){var d=document.getElementById('pm-card')||document.createElement('div');d.id='pm-card';d.className='pre';d.innerHTML='<img src=\"../assets/icons/icon-128.png\"><h1>'+a+'</h1><p>'+b+'</p>'+(c?'<div class=u>'+c+'</div>':'');document.body.appendChild(d);void d.offsetWidth;d.className=''}," +
    "cardOff:function(){var d=document.getElementById('pm-card');if(d){d.className='off';setTimeout(function(){d.remove()},700)}}};return 1})()");

  /* ---- pointer helpers ---- */
  var cx = 500, cy = 280;
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  async function mv(x, y, ms, buttons) {
    var steps = Math.max(2, Math.round(ms / 16)), x0 = cx, y0 = cy;
    for (var i = 1; i <= steps; i++) {
      var t = ease(i / steps);
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x - x0) * t, y: y0 + (y - y0) * t, button: buttons ? 'left' : 'none', buttons: buttons || 0 });
      await sleep(14);
    }
    cx = x; cy = y;
  }
  async function down(btn) { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: btn || 'left', buttons: btn === 'right' ? 2 : 1, clickCount: 1 }); }
  async function up(btn) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: btn || 'left', buttons: 0, clickCount: 1 }); }
  async function click(x, y, ms) { await mv(x, y, ms || 500); await down(); await sleep(70); await up(); }
  async function rect(id) { return ev("(function(){var e=document.getElementById(" + JSON.stringify(id) + ");if(!e)return null;var r=e.getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()"); }

  /* ---- the pictures, laid out so the whole set fits the frame ---- */
  var names = ['City lights', 'Neon street', 'Red tree', 'Night drive', 'Blue towers', 'Deep city'];
  var pos = [];
  for (var i = 0; i < 6; i++) pos.push([60 + (i % 3) * 360, 40 + Math.floor(i / 3) * 250]);
  async function addPic(i) {
    var art = 'data:image/jpeg;base64,' + fs.readFileSync('C:/Users/Admin/AppData/Local/Temp/pics/' + i + '.jpg').toString('base64');
    await ev("KanvazCards.createFromMedia({type:'image',dataUrl:" + JSON.stringify(art) + ",name:'" + names[i] + "',displayW:320,displayH:200,naturalW:640,naturalH:400,originalPath:null},{x:" + pos[i][0] + ",y:" + pos[i][1] + "})");
  }
  /* pre-roll: place everything once, fit the view, then clear. The zoom and pan stay. */
  for (var p = 0; p < 6; p++) { await addPic(p); await sleep(150); }
  await ev("KanvazCards.createNote(1160,40)"); await sleep(300);
  await ev("KanvazCanvas.zoomFit()"); await sleep(900);
  await ev("KanvazCards.clearAll();1"); await sleep(500);
  await ev("document.activeElement&&document.activeElement.blur&&document.activeElement.blur();1");

  /* ---- start recording ---- */
  var frames = [];
  cdp.on('Page.screencastFrame', function(m) {
    var f = OUT + String(frames.length).padStart(5, '0') + '.jpg';
    fs.writeFileSync(f, Buffer.from(m.data, 'base64'));
    frames.push({ file: f, t: m.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: m.sessionId }).catch(function() {});
  });
  await ev("window.__promo.card('Kanvaz','Your references, connected.')"); await sleep(600);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  await sleep(2600);
  await ev("window.__promo.cardOff()"); await sleep(900);

  /* 1 collect */
  await ev("window.__promo.cap('01 Collect','Drop in anything')"); await sleep(500);
  for (var a = 0; a < 6; a++) { await addPic(a); await sleep(520); }
  await sleep(1300);

  /* 2 the wheel on a picture */
  var ids = await ev("Object.keys(KanvazCards.getAll())");
  var r3 = await rect(ids[3]);
  await ev("window.__promo.cap('02 Right-click wheel','Everything one flick away')"); await sleep(400);
  await mv(r3.l + r3.w * 0.5, r3.t + r3.h * 0.45, 800);
  await down('right'); await sleep(900);
  await mv(cx + 75, cy, 450, 2); await sleep(900);
  await mv(cx - 150, cy, 600, 2); await sleep(800);
  await cdp.key('Escape', 'Escape'); await up('right'); await sleep(600);
  await ev("KanvazRadial&&KanvazRadial.close&&KanvazRadial.close();1"); await sleep(300);

  /* 3 rotate from the corner */
  var r1 = await rect(ids[1]);
  await ev("window.__promo.cap('03 Rotate','Grab a corner and turn the card')"); await sleep(400);
  await click(r1.l + r1.w * 0.5, r1.t + r1.h * 0.4, 700); await sleep(500);
  var rr = await rect(ids[1]);
  var corner = [rr.l + rr.w + 12, rr.t + rr.h + 12];
  await mv(corner[0], corner[1], 700); await sleep(500);
  await down(); await sleep(150);
  var ccx = rr.l + rr.w / 2, ccy = rr.t + rr.h / 2, base = Math.atan2(corner[1] - ccy, corner[0] - ccx), rad = Math.hypot(corner[0] - ccx, corner[1] - ccy);
  for (var k = 1; k <= 30; k++) {
    var ang = base - (k / 30) * 0.32;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ccx + Math.cos(ang) * rad, y: ccy + Math.sin(ang) * rad, button: 'left', buttons: 1 });
    cx = ccx + Math.cos(ang) * rad; cy = ccy + Math.sin(ang) * rad; await sleep(24);
  }
  await sleep(300); await up(); await sleep(1300);

  /* 4 rich notes */
  await ev("window.__promo.cap('04 Notes','Rich text, nothing to learn')"); await sleep(400);
  await ev("KanvazCards.createNote(1160,40)"); await sleep(900);
  await ev("(function(){var b=document.querySelector('.rich-body');b.focus();document.execCommand('insertText',false,'Moodboard for the harbour at dusk. Warm rim light, long shadows, a little haze.');return 1})()"); await sleep(900);
  var wr = await ev("(function(){var b=document.querySelector('.rich-body');if(!b)return null;var t=b.firstChild;while(t&&t.nodeType!==3)t=t.firstChild;if(!t)return null;var i=t.textContent.indexOf('harbour');var rg=document.createRange();rg.setStart(t,i);rg.setEnd(t,i+7);var r=rg.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
  if (wr) {
    await mv(wr.x, wr.y, 800); await sleep(300);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', buttons: 1, clickCount: 2 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', buttons: 0, clickCount: 2 });
    await sleep(1700);
  }
  await ev("document.activeElement&&document.activeElement.blur();1"); await cdp.key('Escape', 'Escape'); await sleep(500);

  /* 5 map view */
  await ev("window.__promo.cap('05 Map View','Link the ones that belong together')"); await sleep(400);
  var mb = await ev("(function(){var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Map'})[0];var r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
  await click(mb.x, mb.y, 800); await sleep(2200);
  var bb = await ev("(function(){var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Board'})[0];var r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
  await click(bb.x, bb.y, 700); await sleep(1000);

  /* 6 quiet */
  await ev("window.__promo.cap('06 Focus','Tab hides everything but the board')"); await sleep(500);
  await click(cx - 60, 20 + 60, 400); await sleep(300);
  await cdp.key('Tab', 'Tab', 9); await sleep(2300);
  await cdp.key('Tab', 'Tab', 9); await sleep(900);
  await ev("window.__promo.capOff()"); await sleep(600);

  /* end card */
  await ev("window.__promo.card('Kanvaz','Free. Open source. Offline.','github.com/p4inz-code/kanvaz')"); await sleep(3600);

  await cdp.send('Page.stopScreencast');
  await sleep(400);
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  /* write the frame list with real durations */
  var list = '';
  for (var q = 0; q < frames.length; q++) {
    var dur = q + 1 < frames.length ? frames[q + 1].t - frames[q].t : 1.2;
    list += "file '" + frames[q].file.replace(/\\/g, '/') + "'\nduration " + Math.max(0.005, dur).toFixed(4) + '\n';
  }
  list += "file '" + frames[frames.length - 1].file.replace(/\\/g, '/') + "'\n";
  fs.writeFileSync(OUT + 'list.txt', list);
  console.log('frames', frames.length, 'seconds', (frames[frames.length - 1].t - frames[0].t).toFixed(1));
};
