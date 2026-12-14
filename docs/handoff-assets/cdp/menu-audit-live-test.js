/* Clicks every wheel slot and every list-menu entry on every card type and on the empty board, and reports the ones that throw,
   say they could not run, or change nothing at all. Entries that open a system file window are skipped.
   Run on a fresh profile: CDP_PORT=9373 node run.js menu-audit-live-test.js */
module.exports = async function(cdp) {
  async function ev(c) { return cdp.eval(c); }
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y, button: 'none', buttons: 0 }, o || {})); }
  var fs = require('fs');
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  var gif = 'data:image/gif;base64,' + fs.readFileSync(__dirname + '/anim4.gif').toString('base64');
  await ev("window.__err=[];window.addEventListener('error',function(e){__err.push(e.message)});window.addEventListener('unhandledrejection',function(e){__err.push('rejection '+(e.reason&&e.reason.message||e.reason))});(function(){var t=KanvazUI.toast;})();1");
  var TYPES = ['board', 'image', 'gif', 'note', 'text', 'color', 'frame'];
  async function setup(type) {
    await cdp.key('Escape', 'Escape', 27);
    await ev("(function(){KanvazUI.closeAll&&KanvazUI.closeAll();var o=document.querySelectorAll('.sw-win,#settings-window,.shortcuts-overlay,#shortcuts-overlay,.kz-home,#home-overlay');for(var i=0;i<o.length;i++)o[i].remove();if(typeof KanvazMapView!=='undefined'&&KanvazMapView.isActive())KanvazCommands.runCommand('core.toggleMapView',{});if(KanvazApp.isMoodLockActive&&KanvazApp.isMoodLockActive())KanvazApp.toggleMoodLock();return 1})()");
    await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); KanvazScratchBoard.setTool('select'); KanvazCanvas.zoomReset(); 1");
    var mk = {
      board: "KanvazCards.createNote(900,500).id",
      image: "KanvazCards.createFromMedia({type:'image',dataUrl:'" + gif + "',name:'pic',displayW:300,displayH:220,naturalW:80,naturalH:60,originalPath:null},{x:350,y:250}); Object.keys(KanvazCards.getAll())[0]",
      gif: "KanvazCards.createFromMedia({type:'gif',dataUrl:'" + gif + "',name:'anim',displayW:300,displayH:220,naturalW:80,naturalH:60,originalPath:null},{x:350,y:250}); Object.keys(KanvazCards.getAll())[0]",
      note: "KanvazCards.createNote(350,250).id",
      text: "KanvazCards.createTextCard(350,250).id",
      color: "(KanvazCards.createColorSwatch||KanvazCards.createColorCard)(350,250); Object.keys(KanvazCards.getAll())[0]",
      frame: "KanvazCards.createFrame(350,250); Object.keys(KanvazCards.getAll())[0]"
    };
    var id = await ev(mk[type]); await cdp.sleep(350);
    await ev("document.activeElement&&document.activeElement.blur(); KanvazCards.deselectAll(); __err.length=0; document.getElementById('toast-container').innerHTML=''; 1"); await cdp.sleep(120);
    if (type === 'board') return { x: 500, y: 350 };
    var p = JSON.parse(await ev("(function(){var e=document.getElementById('" + id + "');if(!e)return 'null';var r=e.getBoundingClientRect();return JSON.stringify({x:r.left+Math.min(60,r.width/2),y:r.top+(e.classList.contains('card-frame')||e.querySelector('.frame-title')?10:r.height/2)})})()"));
    return p;
  }
  var snapJs = "(function(){var c=KanvazCards.getAll(),o=[];for(var k in c){var q=c[k];o.push([q.type,Math.round(q.x),Math.round(q.y),Math.round(q.w),Math.round(q.h),q.z,q.pinned,q.hidden,q.rot,q.name,q.highlighted,q.groupId,q.stack,q.objectFit,q.flipH,q.flipV,q.crop?1:0])}var v=KanvazCanvas.getViewport();return JSON.stringify([o,KanvazCards.getSelectedIds().length,Math.round(v.tx),Math.round(v.ty),v.scale,document.body.className,document.querySelectorAll('body *').length,(document.querySelector('#dialog-overlay.visible')?1:0),document.querySelector('.side-panel.open,#side-panel.open')?1:0,document.getElementById('toast-container').textContent])})()";
  async function rclick(p) {
    await m('mouseMoved', p.x, p.y); await m('mousePressed', p.x, p.y, { button: 'right', buttons: 2, clickCount: 1 }); await cdp.sleep(70);
    await m('mouseReleased', p.x, p.y, { button: 'right', buttons: 0, clickCount: 1 }); await cdp.sleep(800);
  }
  var bad = [], tried = 0;
  async function judge(where, before) {
    await cdp.sleep(450); tried++;
    var after = await ev(snapJs), errs = JSON.parse(await ev("JSON.stringify(__err)"));
    var toast = await ev("document.getElementById('toast-container').textContent");
    if (errs.length) bad.push(where + ' ERROR ' + errs.join(' | ').slice(0, 160));
    else if (/could not run|failed|error/i.test(toast)) bad.push(where + ' TOAST ' + toast.slice(0, 100));
    else if (after === before) bad.push(where + ' NO EFFECT');
  }
  /* the wheel */
  await ev("KanvazUI_Extended.updateSettings({contextStyle:'radial',radialDesign:'pie',radialSize:100,radialWheels:null,radialOpeners:{Actions:'Right',Arrange:'Off',Style:'Off'}}); 1"); await cdp.sleep(800);
  var wheelNames = ['Actions', 'Arrange', 'Style'];
  for (var wi = 0; wi < 3; wi++) {
    var op = { Actions: 'Off', Arrange: 'Off', Style: 'Off' }; op[wheelNames[wi]] = 'Right';
    await ev("KanvazUI_Extended.updateSettings({contextStyle:'radial',radialOpeners:" + JSON.stringify(op) + "}); 1"); await cdp.sleep(800);
    for (var ti = 0; ti < TYPES.length; ti++) {
      for (var slot = 0; slot < 8; slot++) {
        var p = await setup(TYPES[ti]); if (!p) { bad.push(TYPES[ti] + ' could not be created'); break; }
        await rclick(p);
        var s = JSON.parse(await ev("(function(){var n=document.querySelector('#radial-menu [data-k=\"" + slot + "\"]');if(!n||!KanvazRadial.isOpen())return 'null';var r=n.getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2,label:n.getAttribute('aria-label')})})()"));
        if (!s) { bad.push('wheel ' + wheelNames[wi] + '/' + TYPES[ti] + ' slot ' + slot + ' did not open'); continue; }
        if (s.label === 'empty') continue;
        var before = await ev(snapJs);
        await m('mouseMoved', s.x, s.y); await cdp.sleep(60); await m('mousePressed', s.x, s.y, { button: 'left', buttons: 1, clickCount: 1 }); await m('mouseReleased', s.x, s.y, { button: 'left', buttons: 0, clickCount: 1 });
        await judge('wheel ' + wheelNames[wi] + '/' + TYPES[ti] + ' ' + s.label, before);
      }
      console.log('done wheel', wheelNames[wi], TYPES[ti], 'bad so far', bad.length);
    }
  }
  /* the plain list */
  await ev("KanvazUI_Extended.updateSettings({contextStyle:'list'}); 1"); await cdp.sleep(900);
  for (var t2 = 0; t2 < TYPES.length; t2++) {
    var p0 = await setup(TYPES[t2]); await rclick(p0);
    var labels = JSON.parse(await ev("JSON.stringify([].map.call(document.querySelectorAll('#context-menu.visible > *'),function(n){return n.textContent.trim()}))"));
    if (!labels.length) { bad.push('list ' + TYPES[t2] + ' did not open'); continue; }
    for (var li = 0; li < labels.length; li++) {
      if (!labels[li] || /export|import|file reference|open file|reveal|save|relink|locate|replace|change media/i.test(labels[li])) continue;
      var p1 = await setup(TYPES[t2]); await rclick(p1);
      var it = JSON.parse(await ev("(function(){var n=document.querySelectorAll('#context-menu.visible > *')[" + li + "];if(!n)return 'null';var r=n.getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2,h:r.height})})()"));
      if (!it || it.h < 8) continue;
      var b2 = await ev(snapJs);
      await m('mouseMoved', it.x, it.y); await m('mousePressed', it.x, it.y, { button: 'left', buttons: 1, clickCount: 1 }); await m('mouseReleased', it.x, it.y, { button: 'left', buttons: 0, clickCount: 1 });
      await judge('list ' + TYPES[t2] + ' "' + labels[li].replace(/\s+/g, ' ').slice(0, 40) + '"', b2);
    }
    console.log('done list', TYPES[t2], 'bad so far', bad.length);
  }
  fs.writeFileSync(__dirname + '/menu-audit-result.txt', 'tried ' + tried + '\n' + bad.join('\n') + '\n');
  console.log('tried', tried, 'flagged', bad.length);
};
