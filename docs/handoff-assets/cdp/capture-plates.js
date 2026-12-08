/* Records CLEAN plates of the real app for the promo compositor: no captions, no cursor. Also logs every pointer move, click and key,
   scene markers, and the on-screen rectangles of the controls the callouts point at.
   Run: CDP_PORT=9342 node run.js capture-plates.js
   Output: Temp/plates/frames/*.jpg and Temp/plates/track.json (read by tools/promo/render.py) */
module.exports = async function(cdp) {
  var fs = require('fs');
  var VERT = !!process.env.VERT;
  var ROOT = 'C:/Users/Admin/AppData/Local/Temp/' + (VERT ? 'plates-v/' : 'plates/');
  var OUT = ROOT + 'frames/';
  try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (e) { /* none */ }
  fs.mkdirSync(OUT, { recursive: true });
  async function ev(c) { return cdp.eval(c); }
  var sleep = cdp.sleep;
  var now = function() { return Date.now() / 1000; };
  var track = { events: [], markers: [], rects: {}, frames: [], viewport: VERT ? [900, 1600] : [1600, 900], scale: 1.53 };

  function mk(name) { track.markers.push({ t: now(), name: name }); }
  async function rectOf(name, js) { var r = await ev(js); track.rects[name] = { t: now(), r: r }; return r; }

  /* ---- setup ---- */
  await cdp.send('Page.reload', { ignoreCache: true }); await sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()"); await sleep(400);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: VERT ? 900 : 1600, height: VERT ? 1600 : 900, deviceScaleFactor: 1.53, mobile: false });
  await sleep(900);
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false,taskWidget:{show:false},contextStyle:'radial',animationsOn:true,autoHideChrome:false})");
  await ev("KanvazCards.clearAll(); KanvazSidePanel.close&&KanvazSidePanel.close(); 1");
  await ev("(function(){var c=document.createElement('style');c.textContent='#toast-container{display:none!important}';document.head.appendChild(c);return 1})()");

  /* ---- pointer helpers that also log ---- */
  var VW = VERT ? 900 : 1600, VH = VERT ? 1600 : 900;
  var cx = VW / 2, cy = VH / 2;
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  async function raw(type, x, y, o) {
    var p = { type: type, x: x, y: y, button: 'none', buttons: 0, clickCount: 0 };
    for (var k in (o || {})) p[k] = o[k];
    track.events.push({ t: now(), type: type, x: x, y: y, button: p.button, buttons: p.buttons, mod: p.modifiers || 0 });
    await cdp.send('Input.dispatchMouseEvent', p);
  }
  async function mv(x, y, ms, o) {
    var steps = Math.max(2, Math.round(ms / 16)), x0 = cx, y0 = cy;
    for (var i = 1; i <= steps; i++) {
      var t = ease(i / steps);
      await raw('mouseMoved', x0 + (x - x0) * t, y0 + (y - y0) * t, o);
      await sleep(12);
    }
    cx = x; cy = y;
  }
  async function down(btn, o) { var p = { button: btn || 'left', buttons: btn === 'right' ? 2 : 1, clickCount: 1 }; for (var k in (o || {})) p[k] = o[k]; await raw('mousePressed', cx, cy, p); }
  async function up(btn, o) { var p = { button: btn || 'left', buttons: 0, clickCount: 1 }; for (var k in (o || {})) p[k] = o[k]; await raw('mouseReleased', cx, cy, p); }
  async function click(x, y, ms) { await mv(x, y, ms || 500); await down(); await sleep(70); await up(); }
  async function rect(id) { return ev("(function(){var e=document.getElementById(" + JSON.stringify(id) + ");if(!e)return null;var r=e.getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()"); }
  async function btnRect(label) { return ev("(function(){var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()===" + JSON.stringify(label) + "})[0];if(!b)return null;var r=b.getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()"); }

  /* ---- pictures ---- */
  var NOTE_X = VERT ? 40 : 1360, NOTE_Y = VERT ? 1040 : 60;
  var names = ['City lights', 'Neon street', 'Red tree', 'Night drive', 'Blue towers', 'Deep city', 'Neon towers', 'Violet world'];
  var pos = [];
  for (var i = 0; i < 8; i++) pos.push(VERT ? [40 + (i % 2) * 330, 60 + Math.floor(i / 2) * 235] : [40 + (i % 4) * 330, 60 + Math.floor(i / 4) * 235]);
  async function addPic(i) {
    var art = 'data:image/jpeg;base64,' + fs.readFileSync('C:/Users/Admin/AppData/Local/Temp/pics/' + i + '.jpg').toString('base64');
    await ev("KanvazCards.createFromMedia({type:'image',dataUrl:" + JSON.stringify(art) + ",name:'" + names[i] + "',displayW:300,displayH:187,naturalW:640,naturalH:400,originalPath:null},{x:" + pos[i][0] + ",y:" + pos[i][1] + "})");
  }
  for (var p0 = 0; p0 < 8; p0++) { await addPic(p0); await sleep(120); }
  await ev("KanvazCards.createNote(" + NOTE_X + "," + NOTE_Y + ")"); await sleep(250);
  await ev("KanvazCanvas.zoomFit()"); await sleep(900);
  await ev("KanvazCards.clearAll();1"); await sleep(500);
  await ev("document.activeElement&&document.activeElement.blur&&document.activeElement.blur();1");

  /* ---- start recording ---- */
  var frames = [];
  cdp.on('Page.screencastFrame', function(m) {
    var f = OUT + String(frames.length).padStart(5, '0') + '.jpg';
    fs.writeFileSync(f, Buffer.from(m.data, 'base64'));
    frames.push({ f: f.split('/').pop(), t: m.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: m.sessionId }).catch(function() {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: VERT ? 1400 : 2600, maxHeight: VERT ? 2500 : 1463, everyNthFrame: 1 });
  await sleep(700);
  mk('empty');
  await rectOf('canvas', "(function(){var r=document.getElementById('canvas-container').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()");
  await rectOf('rail', "(function(){var r=document.getElementById('rail-boards').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()");
  await sleep(900);

  /* A: the board fills on the beat (0.4615 s) */
  mk('fill-start');
  for (var a = 0; a < 8; a++) { mk('pic' + a); await addPic(a); await sleep(462); }
  mk('fill-end');
  await sleep(900);
  var ids = await ev("Object.keys(KanvazCards.getAll())");
  for (var q = 0; q < ids.length; q++) track.rects['card' + q] = { t: now(), r: await rect(ids[q]) };

  /* B: wheel */
  var r5 = await rect(ids[5]);
  mk('wheel-start');
  await mv(r5.l + r5.w * 0.5, r5.t + r5.h * 0.45, 900);
  await sleep(300);
  await down('right'); await sleep(850);
  await rectOf('wheel', "(function(){var e=document.getElementById('radial-menu');if(!e)return null;var r=e.getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()");
  await mv(cx + 78, cy, 520, { button: 'right', buttons: 2 }); await sleep(750);
  await mv(cx - 156, cy, 650, { button: 'right', buttons: 2 }); await sleep(750);
  await cdp.key('Escape', 'Escape'); await up('right'); await sleep(500);
  await ev("KanvazRadial&&KanvazRadial.close&&KanvazRadial.close();1"); await sleep(300);
  mk('wheel-end');

  /* C: rotate from a corner */
  var r1 = await rect(ids[1]);
  mk('rotate-start');
  await click(r1.l + r1.w * 0.5, r1.t + r1.h * 0.4, 800); await sleep(500);
  var rr = await rect(ids[1]);
  var corner = [rr.l + rr.w + 12, rr.t + rr.h + 12];
  track.rects.corner = { t: now(), r: { x: corner[0], y: corner[1] } };
  await mv(corner[0], corner[1], 800); await sleep(450);
  await down(); await sleep(150);
  var ccx = rr.l + rr.w / 2, ccy = rr.t + rr.h / 2, base = Math.atan2(corner[1] - ccy, corner[0] - ccx), rad = Math.hypot(corner[0] - ccx, corner[1] - ccy);
  for (var k = 1; k <= 36; k++) {
    var ang = base - (k / 36) * 0.38;
    cx = ccx + Math.cos(ang) * rad; cy = ccy + Math.sin(ang) * rad;
    await raw('mouseMoved', cx, cy, { button: 'left', buttons: 1, modifiers: k > 24 ? 8 : 0 });
    await sleep(22);
  }
  await sleep(300); await up(); await sleep(900);
  mk('rotate-end');

  /* D: rich text */
  mk('notes-start');
  await ev("KanvazCards.createNote(" + NOTE_X + "," + NOTE_Y + ")"); await sleep(900);
  await ev("(function(){var b=document.querySelector('.rich-body');b.focus();document.execCommand('insertText',false,'Moodboard for the harbour at dusk. Warm rim light, long shadows, a little haze.');return 1})()"); await sleep(900);
  var wr = await ev("(function(){var b=document.querySelector('.rich-body');if(!b)return null;var t=b.firstChild;while(t&&t.nodeType!==3)t=t.firstChild;if(!t)return null;var i=t.textContent.indexOf('harbour');var rg=document.createRange();rg.setStart(t,i);rg.setEnd(t,i+7);var r=rg.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
  if (wr) {
    await mv(wr.x, wr.y, 850); await sleep(300);
    await raw('mousePressed', cx, cy, { button: 'left', buttons: 1, clickCount: 2 });
    await raw('mouseReleased', cx, cy, { button: 'left', buttons: 0, clickCount: 2 });
    await sleep(500);
    await rectOf('bar', "(function(){var e=document.querySelector('.rt-bar');if(!e)return null;var r=e.getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()");
    await sleep(1300);
  }
  await ev("document.activeElement&&document.activeElement.blur();1"); await cdp.key('Escape', 'Escape'); await sleep(500);
  mk('notes-end');

  /* E: map view */
  mk('map-start');
  var mb = await btnRect('Map'); track.rects.mapbtn = { t: now(), r: mb };
  await click(mb.l + mb.w / 2, mb.t + mb.h / 2, 850); await sleep(2300);
  mk('map-shown');
  var bb = await btnRect('Board');
  await click(bb.l + bb.w / 2, bb.t + bb.h / 2, 750); await sleep(1100);
  mk('map-end');

  /* F: the PureRef board. Pre-roll once to find the fit view, then drop at that view so the pictures land where they belong. */
  await ev("KanvazCards.clearAll();1"); await sleep(500);
  await ev("KanvazApp.handleDroppedFiles([{path:'F:/OBL/Kanvaz/for promo.pur',name:'for promo.pur'}],{x:300,y:200}); 1"); await sleep(6500);
  await ev("KanvazCanvas.zoomFit()"); await sleep(800);
  var fit = await ev("({s:KanvazCanvas.getScale(),x:KanvazCanvas.getTx(),y:KanvazCanvas.getTy()})");
  var pids0 = await ev("Object.keys(KanvazCards.getAll())");
  var prect = [];
  for (var z0 = 0; z0 < pids0.length; z0++) prect.push(await rect(pids0[z0]));
  track.rects.purfit = { t: now(), r: prect };
  await ev("KanvazCards.clearAll();1"); await sleep(600);
  await ev("KanvazCanvas.setZoom(" + fit.s + ", 0, 0); 1");
  await ev("(function(){var cur=[KanvazCanvas.getTx(),KanvazCanvas.getTy()];KanvazCanvas.panBy&&KanvazCanvas.panBy(" + fit.x + "-cur[0]," + fit.y + "-cur[1]);return 1})()"); await sleep(500);
  await mv(VW * 0.56, VH * 0.71, 700); await sleep(500);
  mk('pur-start'); await sleep(1100);
  await ev("KanvazApp.handleDroppedFiles([{path:'F:/OBL/Kanvaz/for promo.pur',name:'for promo.pur'}],{x:300,y:200}); 1");
  mk('pur-drop');
  for (var wt = 0; wt < 200; wt++) { var nc = await ev("Object.keys(KanvazCards.getAll()).length"); if (nc > 0) break; await sleep(50); }
  mk('pur-landed'); await sleep(2800);
  /* app-driven push in on one picture: real vector zoom, eased */
  var tgt = await ev("(function(){var ids=Object.keys(KanvazCards.getAll());var best=null;ids.forEach(function(i){var c=KanvazCards.getAll()[i];if(!best||c.w*c.h>best.a)best={id:i,a:c.w*c.h,cx:c.x+c.w/2,cy:c.y+c.h/2}});return best})()");
  var pv = await ev("(function(){var c=document.getElementById('canvas-container').getBoundingClientRect();var e=document.getElementById(" + JSON.stringify(tgt.id) + ");var r=e.getBoundingClientRect();return {x:r.left+r.width/2-c.left,y:r.top+r.height/2-c.top}})()");
  mk('pur-push');
  for (var st = 1; st <= 40; st++) {
    var u = st / 40, e2 = 1 - Math.pow(1 - u, 3);
    await ev("(function(){var c=document.getElementById('canvas-container').getBoundingClientRect();var tgtS=" + fit.s + "*(1+" + (e2 * 2.4) + ");var s0=KanvazCanvas.getScale();KanvazCanvas.setZoom(tgtS," + pv.x + "," + pv.y + ");return 1})()");
    await sleep(30);
  }
  await sleep(1300);
  mk('pur-end');
  var pids = await ev("Object.keys(KanvazCards.getAll())");
  for (var z = 0; z < pids.length; z++) track.rects['pur' + z] = { t: now(), r: await rect(pids[z]) };

  /* G: focus, contrast, light */
  await ev("KanvazCards.clearAll();1");
  for (var w = 0; w < 6; w++) { await addPic(w); await sleep(60); }
  await ev("KanvazCanvas.zoomFit()"); await sleep(900);
  await click(VW / 2, VH / 2, 600); await sleep(300);
  mk('tab-start');
  await cdp.key('Tab', 'Tab', 9); await sleep(2000);
  await cdp.key('Tab', 'Tab', 9); await sleep(1200);
  mk('tab-end');
  mk('contrast-start');
  await ev("KanvazUI_Extended.updateSettings({highContrast:true})"); await sleep(1800);
  await ev("KanvazUI_Extended.updateSettings({highContrast:false})"); await sleep(1200);
  mk('contrast-end');
  mk('light-start');
  await ev("KanvazUI_Extended.updateSettings({theme:'light'})"); await sleep(1800);
  await ev("KanvazUI_Extended.updateSettings({theme:'dark'})"); await sleep(1200);
  mk('light-end');

  /* H: home and a template */
  mk('home-start');
  await ev("KanvazBoards.showHomeScreen()"); await sleep(1500);
  await rectOf('home', "(function(){var e=document.querySelector('.hm-card');if(!e)return null;var r=e.getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()");
  var rows = await ev("[].map.call(document.querySelectorAll('.hm-it'),function(e){var r=e.getBoundingClientRect();return {t:e.textContent.trim().slice(0,28),l:r.left,tp:r.top,w:r.width,h:r.height}})");
  track.rects.homerows = { t: now(), r: rows };
  var film = rows.filter(function(x) { return /Filmmaking/.test(x.t); })[0];
  if (film) { await mv(film.l + film.w / 2, film.tp + film.h / 2, 900); await sleep(700); await down(); await sleep(70); await up(); await sleep(2800); }
  mk('home-end');
  await ev("document.getElementById('rail-tasks').click()"); await sleep(1200);
  mk('tasks-shown'); await sleep(1200);

  await cdp.send('Page.stopScreencast'); await sleep(500);
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  track.frames = frames;
  fs.writeFileSync(ROOT + 'track.json', JSON.stringify(track));
  console.log('frames', frames.length, 'seconds', (frames[frames.length - 1].t - frames[0].t).toFixed(1), 'events', track.events.length);
};
