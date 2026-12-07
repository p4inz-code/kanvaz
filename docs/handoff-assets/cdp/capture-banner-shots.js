/* Zoomed board shots for the README banner. Run: CDP_PORT=9341 node run.js capture-banner-shots.js */
module.exports = async function(cdp) {
  var D = 'C:/Users/Admin/AppData/Local/Temp/shots/';
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();return 1})()");
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false,taskWidget:{show:false}})");
  await ev("KanvazBoards.useTemplate({id:'mood-board',name:'Mood Board'}).then(function(){return 1})"); await cdp.sleep(2500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();return 1})()");
  for (var i = 0; i < 6; i++) {
    var art = 'data:image/jpeg;base64,' + require('fs').readFileSync('C:/Users/Admin/AppData/Local/Temp/pics/' + i + '.jpg').toString('base64');
    var nm = ['City lights', 'Neon street', 'Red tree', 'Night drive', 'Blue towers', 'Deep city'][i];
    await ev("KanvazCards.createFromMedia({type:'image',dataUrl:" + JSON.stringify(art) + ",name:'" + nm + "',displayW:320,displayH:200,naturalW:640,naturalH:400,originalPath:null},{x:" + (40 + (i % 3) * 360) + ",y:" + (640 + Math.floor(i / 3) * 250) + "})");
    await cdp.sleep(300);
  }
  await ev("KanvazSidePanel.close&&KanvazSidePanel.close();1");
  var ids = await ev("(function(){var a=KanvazCards.getAll(),o={img:[],other:[]};Object.keys(a).forEach(function(k){(a[k].type==='image'?o.img:o.other).push(k)});return o})()");
  await ev("KanvazCanvas.zoomFit(" + JSON.stringify(ids.img) + ")"); await cdp.sleep(900);
  await ev("document.body.click();1"); await cdp.key('Escape', 'Escape'); await cdp.sleep(500);
  await cdp.shot(D + 'banner-pictures.png');
  await ev("KanvazCanvas.zoomFit(" + JSON.stringify(ids.other) + ")"); await cdp.sleep(900);
  await cdp.shot(D + 'banner-notes.png');
  console.log('ok', ids.img.length, ids.other.length);
};
