/* Home, Properties, Layers and Tasks in Dark, Light and both High contrast themes. Screenshots go to Temp. Run: CDP_PORT=9334 node run.js visual-4themes.js */
module.exports = async function(cdp) {
  var T = 'C:/Users/Admin/AppData/Local/Temp/';
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();KanvazCards.clearAll();return 1})()");
  var art = await ev("(function(){var c=document.createElement('canvas');c.width=320;c.height=200;var g=c.getContext('2d');var gr=g.createLinearGradient(0,0,0,200);gr.addColorStop(0,'#3a2f6b');gr.addColorStop(1,'#e0527a');g.fillStyle=gr;g.fillRect(0,0,320,200);return c.toDataURL('image/jpeg',0.85)})()");
  await ev("KanvazBoards.useTemplate({id:'ui-ux-design',name:'UI/UX Design'})"); await cdp.sleep(900);
  await ev("KanvazCards.createFromMedia({type:'image',dataUrl:" + JSON.stringify(art) + ",name:'Neon alley',displayW:320,displayH:200,naturalW:320,naturalH:200,originalPath:null},{x:1200,y:60})"); await cdp.sleep(300);
  await ev("KanvazCanvas.zoomFit()"); await cdp.sleep(400);
  var combos = [['dark', false, 'dark'], ['light', false, 'light'], ['dark', true, 'hc-dark'], ['light', true, 'hc-light']];
  for (var i = 0; i < combos.length; i++) {
    var c = combos[i];
    await ev("KanvazUI_Extended.updateSettings({theme:'" + c[0] + "',highContrast:" + c[1] + "})"); await cdp.sleep(500);
    await ev("var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');KanvazBoards.showHomeScreen();1"); await cdp.sleep(900);
    await cdp.shot(T + 'v-home-' + c[2] + '.png');
    await ev("var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');1");
    var ids = await ev("Object.keys(KanvazCards.getAll()).filter(function(k){return KanvazCards.getAll()[k].type==='image'})");
    await ev("KanvazCards.selectCard(" + JSON.stringify(ids[0]) + ")");
    for (var sec of ['properties', 'layers', 'tasks']) {
      await ev("document.getElementById('rail-" + sec + "').click()"); await cdp.sleep(550);
      await cdp.shot(T + 'v-' + sec + '-' + c[2] + '.png');
    }
    await ev("KanvazSidePanel.close&&KanvazSidePanel.close();1");
  }
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false})");
  return 'ok';
};
