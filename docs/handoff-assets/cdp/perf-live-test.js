/* Frame times on a heavy board: 300 note cards, 120 pen strokes with pressure (200 points each) and 60 arrows.
   Measures pan, zoom, card drag and pen drawing. Run on a fresh profile: CDP_PORT=9372 node run.js perf-live-test.js */
module.exports = async function(cdp) {
  async function ev(c) { return cdp.eval(c); }
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y, button: 'none', buttons: 0 }, o || {})); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazScratchBoard.clearStrokes(); KanvazCanvas.zoomReset(); 1");
  await ev("(function(){for(var i=0;i<300;i++)KanvazCards.createNote((i%20)*260,Math.floor(i/20)*220);KanvazCards.deselectAll();return 1})()");
  await ev("(function(){var s=[];for(var i=0;i<120;i++){var pts=[],ox=(i%12)*430,oy=Math.floor(i/12)*330;for(var j=0;j<200;j++)pts.push({x:ox+j*2,y:oy+40*Math.sin(j/9),k:0.6+0.8*Math.abs(Math.sin(j/23))});s.push({tool:'pen',color:'#e0a82e',width:6,opacity:1,points:pts})}for(var a=0;a<60;a++)s.push({tool:'arrow',color:'#7c5cfc',width:4,opacity:1,points:[{x:a*90,y:a*55},{x:a*90+300,y:a*55+120}]});KanvazScratchBoard.setState({strokes:s});KanvazScratchBoard.redraw();return 1})()");
  await cdp.sleep(1500);
  await ev("window.__f=[];window.__go=false;(function loop(t){var last=performance.now();function f(){var n=performance.now();if(window.__go)window.__f.push(n-last);last=n;requestAnimationFrame(f)}requestAnimationFrame(f)})();1");
  async function measure(label, action) {
    await ev("window.__f=[];window.__go=true;1");
    await action();
    await ev("window.__go=false;1");
    var r = JSON.parse(await ev("(function(){var f=window.__f.slice(1).sort(function(a,b){return a-b});if(!f.length)return '{}';var sum=0;for(var i=0;i<f.length;i++)sum+=f[i];return JSON.stringify({frames:f.length,avg:Math.round(sum/f.length*10)/10,p95:Math.round(f[Math.floor(f.length*0.95)]*10)/10,worst:Math.round(f[f.length-1]*10)/10,over50:f.filter(function(x){return x>50}).length})})()"));
    console.log(label, JSON.stringify(r));
    await cdp.sleep(400);
  }
  await measure('pan', async function() {
    await ev("KanvazCanvas.setHandTool(true);1");
    await m('mouseMoved', 900, 500); await m('mousePressed', 900, 500, { button: 'left', buttons: 1, clickCount: 1 });
    for (var i = 1; i <= 90; i++) { await m('mouseMoved', 900 - i * 6, 500 - i * 3, { button: 'left', buttons: 1 }); await cdp.sleep(8); }
    await m('mouseReleased', 360, 230, { button: 'left', buttons: 0, clickCount: 1 });
    await ev("KanvazCanvas.setHandTool(false);1");
  });
  await measure('zoom', async function() {
    for (var i = 0; i < 60; i++) { await m('mouseWheel', 640, 400, { deltaX: 0, deltaY: i < 30 ? 100 : -100 }); await cdp.sleep(16); }
  });
  await ev("KanvazCanvas.zoomReset();1"); await cdp.sleep(600);
  var box = JSON.parse(await ev("(function(){var e=[].filter.call(document.querySelectorAll('.card'),function(c){var r=c.getBoundingClientRect();return r.left>200&&r.top>200&&r.right<900&&r.bottom<600})[0];var r=e.getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+20})})()"));
  await measure('card drag', async function() {
    await m('mouseMoved', box.x, box.y); await m('mousePressed', box.x, box.y, { button: 'left', buttons: 1, clickCount: 1 });
    for (var i = 1; i <= 90; i++) { await m('mouseMoved', box.x + i * 3, box.y + i, { button: 'left', buttons: 1 }); await cdp.sleep(8); }
    await m('mouseReleased', box.x + 270, box.y + 90, { button: 'left', buttons: 0, clickCount: 1 });
  });
  await measure('select all drag', async function() {
    await ev("KanvazCards.selectAll&&KanvazCards.selectAll();1"); await cdp.sleep(200);
    var b = JSON.parse(await ev("(function(){var e=[].filter.call(document.querySelectorAll('.card'),function(c){var r=c.getBoundingClientRect();return r.left>200&&r.top>200&&r.right<900&&r.bottom<600})[0];var r=e.getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+20})})()"));
    await m('mouseMoved', b.x, b.y); await m('mousePressed', b.x, b.y, { button: 'left', buttons: 1, clickCount: 1 });
    for (var i = 1; i <= 40; i++) { await m('mouseMoved', b.x + i * 4, b.y, { button: 'left', buttons: 1 }); await cdp.sleep(8); }
    await m('mouseReleased', b.x + 160, b.y, { button: 'left', buttons: 0, clickCount: 1 });
  });
  await ev("KanvazCards.deselectAll(); KanvazScratchBoard.setTool('pen');1"); await cdp.sleep(300);
  await measure('pen drawing', async function() {
    await m('mouseMoved', 300, 300); await m('mousePressed', 300, 300, { button: 'left', buttons: 1, clickCount: 1 });
    for (var i = 1; i <= 90; i++) { await m('mouseMoved', 300 + i * 6, 300 + 60 * Math.sin(i / 8), { button: 'left', buttons: 1 }); await cdp.sleep(8); }
    await m('mouseReleased', 840, 300, { button: 'left', buttons: 0, clickCount: 1 });
  });
};
