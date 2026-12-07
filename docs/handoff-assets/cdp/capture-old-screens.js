/* Retakes the screens that still showed an old interface: Scratch Board, Annotate, Export, Profiles, About, MoodLock.
   Run: CDP_PORT=9342 node run.js capture-old-screens.js   Output: Temp/shots2/ */
module.exports = async function(cdp) {
  var D = 'C:/Users/Admin/AppData/Local/Temp/shots2/';
  require('fs').mkdirSync(D, { recursive: true });
  var fs = require('fs');
  async function ev(c) { return cdp.eval(c); }
  async function shot(n) { await cdp.sleep(600); await cdp.shot(D + n + '.png'); console.log('shot', n); }
  async function safe(n, fn) { try { await fn(); } catch (e) { console.log('FAILED', n, e.message.slice(0, 120)); } }
  async function mouse(type, x, y, extra) {
    var p = { type: type, x: x, y: y, button: 'none', buttons: 0, clickCount: 0 };
    for (var k in (extra || {})) p[k] = extra[k];
    await cdp.send('Input.dispatchMouseEvent', p);
  }
  async function drag(pts) {
    await mouse('mouseMoved', pts[0][0], pts[0][1]);
    await mouse('mousePressed', pts[0][0], pts[0][1], { button: 'left', buttons: 1, clickCount: 1 });
    for (var i = 1; i < pts.length; i++) { await mouse('mouseMoved', pts[i][0], pts[i][1], { button: 'left', buttons: 1 }); await cdp.sleep(16); }
    await mouse('mouseReleased', pts[pts.length - 1][0], pts[pts.length - 1][1], { button: 'left', buttons: 0, clickCount: 1 });
  }
  async function board() {
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
    await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()"); await cdp.sleep(400);
    await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false,taskWidget:{show:false}})");
    await ev("KanvazBoards.useTemplate({id:'mood-board',name:'Mood Board'}).then(function(){return 1})"); await cdp.sleep(2500);
    await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();return 1})()");
    var names = ['City lights', 'Neon street', 'Red tree', 'Night drive', 'Blue towers', 'Deep city'];
    for (var i = 0; i < 6; i++) {
      var art = 'data:image/jpeg;base64,' + fs.readFileSync('C:/Users/Admin/AppData/Local/Temp/pics/' + i + '.jpg').toString('base64');
      await ev("KanvazCards.createFromMedia({type:'image',dataUrl:" + JSON.stringify(art) + ",name:'" + names[i] + "',displayW:320,displayH:200,naturalW:640,naturalH:400,originalPath:null},{x:" + (40 + (i % 3) * 360) + ",y:" + (640 + Math.floor(i / 3) * 250) + "})");
      await cdp.sleep(250);
    }
    await ev("KanvazSidePanel.close&&KanvazSidePanel.close();1");
  }
  async function imageIds() { return ev("Object.keys(KanvazCards.getAll()).filter(function(k){return KanvazCards.getAll()[k].type==='image'})"); }
  async function centerOn(id) {
    await ev("KanvazCanvas.zoomFit(" + JSON.stringify([id]) + ")"); await cdp.sleep(700);
  }

  await board();
  var ids = await imageIds();

  /* Scratch Board: pen strokes over the pictures */
  await safe('scratch', async function() {
    await ev("KanvazCanvas.zoomFit(" + JSON.stringify(ids) + ")"); await cdp.sleep(700);
    await ev("KanvazScratchBoard.setTool('pen')"); await cdp.sleep(400);
    var r = await ev("(function(){var c=document.getElementById('canvas-container').getBoundingClientRect();return [c.left,c.top,c.width,c.height]})()");
    var cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2;
    var loop = []; for (var a = 0; a <= 6.4; a += 0.2) loop.push([cx - 250 + Math.cos(a) * 190 + a * 25, cy - 40 + Math.sin(a) * 110]);
    await drag(loop);
    var arrow = []; for (var t = 0; t <= 1; t += 0.05) arrow.push([cx + 160 + t * 260, cy + 140 - Math.sin(t * 3) * 60]);
    await drag(arrow);
    await shot('scratch-board');
    await ev("KanvazScratchBoard.setTool('select')"); await cdp.sleep(300);
  });

  /* Annotate from the Properties panel */
  await safe('annotate', async function() {
    await ev("KanvazCards.selectCard(" + JSON.stringify(ids[2]) + ")"); await cdp.sleep(400);
    await ev("document.getElementById('rail-properties').click()"); await cdp.sleep(800);
    await ev("var b=[].filter.call(document.querySelectorAll('#side-panel-content button'),function(x){return /Start Annotating/.test(x.textContent)})[0];b&&b.click();1"); await cdp.sleep(800);
    await ev("KanvazCanvas.zoomFit(" + JSON.stringify([ids[2]]) + ")"); await cdp.sleep(700);
    await shot('annotate');
    await ev("var d=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Done'})[0];d&&d.click();1"); await cdp.sleep(500);
  });

  /* Export dialog */
  await safe('export', async function() {
    await ev("KanvazCards.selectCard(" + JSON.stringify(ids[0]) + ")"); await cdp.sleep(300);
    await ev("KanvazUI.showExportPicker(" + JSON.stringify([ids[0]]) + ")"); await cdp.sleep(1000);
    await shot('export');
    await cdp.key('Escape', 'Escape'); await cdp.sleep(400);
  });

  /* About and Profiles from the account menu */
  await safe('about', async function() {
    await ev("KanvazUI_Extended.showAbout()"); await cdp.sleep(1000); await shot('about');
    await cdp.key('Escape', 'Escape'); await cdp.sleep(400);
    await ev("var b=document.getElementById('account-menu-about');1");
  });
  await safe('profiles', async function() {
    await ev("(function(){var a=document.getElementById('account-btn')||document.querySelector('[id*=account]');a&&a.click();return 1})()"); await cdp.sleep(500);
    await ev("var b=document.getElementById('account-menu-profiles');b&&b.click();1"); await cdp.sleep(1000);
    await shot('profiles');
    await cdp.key('Escape', 'Escape'); await cdp.sleep(400);
  });

  /* MoodLock: on, stepping, parked, and isolate view */
  await safe('isolate', async function() {
    await board(); ids = await imageIds();
    await ev("KanvazCards.selectCard(" + JSON.stringify(ids[0]) + ")");
    await ev("KanvazCards.toggleIsolate()"); await cdp.sleep(900);
    await ev("KanvazCanvas.zoomFit(" + JSON.stringify(ids.slice(0, 1)) + ")"); await cdp.sleep(700);
    await shot('moodlock-isolated');
  });
  await safe('moodlock', async function() {
    await ev("KanvazApp.toggleMoodLock()"); await cdp.sleep(1500); await shot('moodlock-on');
    await cdp.key('ArrowRight', 'ArrowRight', 39); await cdp.sleep(900); await shot('moodlock-stepping');
    await ev("KanvazApp.toggleMoodLock()"); await cdp.sleep(800);
  });
  console.log('done');
};
