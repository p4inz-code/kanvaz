/* Retakes docs/guide/assets/moodlock-parked.png: a small MoodLock window showing one picture, as it would sit next to ZBrush or Blender.
   Run: CDP_PORT=9351 node run.js capture-moodlock-parked.js   Output: Temp/shots3/moodlock-parked.png */
module.exports = async function(cdp) {
  var D = 'C:/Users/Admin/AppData/Local/Temp/shots3/';
  var fs = require('fs');
  fs.mkdirSync(D, { recursive: true });
  async function ev(c) { return cdp.eval(c); }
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
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 760, height: 500, deviceScaleFactor: 2, mobile: false });
  await cdp.sleep(900);
  var ids = await ev("Object.keys(KanvazCards.getAll()).filter(function(k){return KanvazCards.getAll()[k].type==='image'})");
  await ev("KanvazCards.selectCard(" + JSON.stringify(ids[3]) + ")");
  await ev("KanvazCards.toggleIsolate()"); await cdp.sleep(900);
  await ev("KanvazApp.toggleMoodLock()"); await cdp.sleep(2200);
  await ev("KanvazCanvas.zoomFit(" + JSON.stringify([ids[3]]) + ")"); await cdp.sleep(1200);
  await cdp.shot(D + 'moodlock-parked.png');
  console.log('shot', await ev('[innerWidth,innerHeight].join("x")'));
  await ev("KanvazApp.toggleMoodLock()"); await cdp.sleep(500);
};
