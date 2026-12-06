/* Takes the guide and README screenshots from the real app, on template boards. Run: CDP_PORT=9337 node run.js capture-guide-shots.js
   Output goes to C:/Users/Admin/AppData/Local/Temp/shots/ and is then sized into place by tools/place-shots.py. */
module.exports = async function(cdp) {
  var D = 'C:/Users/Admin/AppData/Local/Temp/shots/';
  require('fs').mkdirSync(D, { recursive: true });
  async function ev(c) { return cdp.eval(c); }
  async function theme(t) { await ev("KanvazUI_Extended.updateSettings({theme:'" + t + "',highContrast:false})"); await cdp.sleep(500); }
  async function tpl(id, name) {
    await ev("KanvazBoards.useTemplate(" + JSON.stringify({ id: id, name: name }) + ").then(function(){return 1})"); await cdp.sleep(2500);
    await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
    await ev("KanvazSettingsWindow.close()"); await cdp.sleep(300);
  }
  async function shot(n) { await cdp.sleep(500); await cdp.shot(D + n + '.png'); console.log('shot', n); }
  async function rail(id) { await ev("var e=document.getElementById('" + id + "');e&&e.click();1"); await cdp.sleep(700); }

  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();return 1})()");
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false,contextStyle:'radial',taskWidget:{show:false}})");

  /* a showcase board: the Mood Board template plus painted skyline pictures, so the shots show real picture cards */
  var PAL = [['Neon alley', '#3a2f6b', '#e0527a', '#ffd27a'], ['Sunset dunes', '#7a3b5a', '#f2a35e', '#ffe08a'], ['Teal harbour', '#123f4a', '#3fb6b0', '#cfeee9'],
             ['Night skyline', '#14143a', '#5a4fb0', '#e8e4ff'], ['Ember ridge', '#4a1d2a', '#e86a3a', '#ffc66b'], ['Fog ridge', '#3d5a66', '#a9c7cf', '#f4fbfd']];
  async function addArt() {
    for (var i = 0; i < PAL.length; i++) {
      var p = PAL[i];
      var art = await ev("(function(){var c=document.createElement('canvas');c.width=320;c.height=200;var g=c.getContext('2d');var gr=g.createLinearGradient(0,0,0,200);gr.addColorStop(0,'" + p[1] + "');gr.addColorStop(1,'" + p[2] + "');g.fillStyle=gr;g.fillRect(0,0,320,200);g.fillStyle='" + p[3] + "';g.beginPath();g.arc(" + (90 + i * 28) + ",92,26,0,7);g.fill();g.fillStyle='rgba(10,10,24,0.82)';var x=0,s=" + (i + 3) + ";while(x<320){s=(s*9301+49297)%233280;var w=14+(s%22),h=40+(s%90);g.fillRect(x,200-h,w,h);x+=w+2}return c.toDataURL('image/png')})()");
      await ev("KanvazCards.createFromMedia({type:'image',dataUrl:" + JSON.stringify(art) + ",name:'" + p[0] + "',displayW:320,displayH:200,naturalW:320,naturalH:200,originalPath:null},{x:" + (40 + (i % 3) * 360) + ",y:" + (640 + Math.floor(i / 3) * 250) + "})");
      await cdp.sleep(250);
    }
  }
  async function showcase(name) {
    await ev("KanvazSidePanel.close&&KanvazSidePanel.close();1"); await ev("KanvazCanvas.zoomFit()"); await cdp.key('Escape', 'Escape'); await ev("document.body.click();1"); await cdp.sleep(800); await shot(name);
  }
  await tpl('mood-board', 'Mood Board'); await addArt();
  await showcase('showcase-dark');
  await theme('light'); await showcase('showcase-light'); await theme('dark');
  await ev("KanvazUI_Extended.updateSettings({taskWidget:{show:false}})");
  await tpl('ui-ux-design', 'UI/UX Design Reference'); await ev("KanvazCanvas.zoomFit()"); await showcase('board-view');

  /* panels with a card selected */
  await ev("var c=document.querySelector('.card');c&&c.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,clientX:c.getBoundingClientRect().left+40,clientY:c.getBoundingClientRect().top+40,button:0}));document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));1"); await cdp.sleep(500);
  await rail('rail-properties'); await shot('properties-panel');
  await rail('rail-layers'); await shot('layers-panel');
  await tpl('filmmaking', 'Filmmaking'); await rail('rail-tasks'); await shot('task-tracker');
  await rail('rail-boards');

  /* overlays */
  await ev("KanvazSettingsWindow.open('appearance')"); await cdp.sleep(900); await shot('settings-window'); await ev("KanvazSettingsWindow.close()"); await cdp.sleep(300);
  await ev("KanvazUI.showShortcuts&&KanvazUI.showShortcuts();1"); await cdp.sleep(700); await shot('shortcuts'); await cdp.key('Escape', 'Escape'); await cdp.sleep(300);
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true}));1"); await cdp.sleep(700); await shot('command-palette'); await cdp.key('Escape', 'Escape'); await cdp.sleep(300);
  await ev("KanvazBoards.showHomeScreen()"); await cdp.sleep(1200); await shot('home'); await ev("var s=document.getElementById('startup-screen');if(s)s.remove();1");

  /* map view */
  await tpl('mood-board', 'Mood Board');
  await ev("[].filter.call(document.querySelectorAll('button'),function(b){return b.textContent.trim()==='Map'})[0].click()"); await cdp.sleep(1200); await shot('map-view');
  await ev("[].filter.call(document.querySelectorAll('button'),function(b){return b.textContent.trim()==='Board'})[0].click()"); await cdp.sleep(600);
  /* the radial wheel open on a picture */
  await tpl('mood-board', 'Mood Board'); await addArt();
  await ev("KanvazSidePanel.close&&KanvazSidePanel.close();KanvazCanvas.zoomFit();1"); await cdp.sleep(700);
  var pos = await ev("(function(){var c=[].filter.call(document.querySelectorAll('.card'),function(x){return x.querySelector('img')})[0].getBoundingClientRect();return [Math.round(c.left+c.width/2),Math.round(c.top+c.height/2)]})()");
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos[0], y: pos[1] });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos[0], y: pos[1], button: 'right', buttons: 2, clickCount: 1 });
  await cdp.sleep(600); await shot('radial');
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos[0], y: pos[1], button: 'right', buttons: 0, clickCount: 1 });
  await cdp.key('Escape', 'Escape');
  console.log('done');
};
