/* Performance audit: frame times while panning and zooming boards of 20, 100 and 250 cards. Run: CDP_PORT=9334 node run.js perf-live-audit.js */
module.exports = async function(cdp) {
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  var art = await ev("(function(){var c=document.createElement('canvas');c.width=320;c.height=200;var g=c.getContext('2d');var gr=g.createLinearGradient(0,0,0,200);gr.addColorStop(0,'#3a2f6b');gr.addColorStop(1,'#e0527a');g.fillStyle=gr;g.fillRect(0,0,320,200);return c.toDataURL('image/jpeg',0.8)})()");
  var out = {};
  async function fill(n) {
    await ev("KanvazCards.clearAll()"); await cdp.sleep(200);
    await ev("(function(){for(var i=0;i<" + n + ";i++){var k=i%3===0?KanvazCards.createNote((i%15)*360,Math.floor(i/15)*260):KanvazCards.createFromMedia({type:'image',dataUrl:" + JSON.stringify(art) + ",name:'Card '+i,displayW:320,displayH:200,naturalW:320,naturalH:200,originalPath:null},{x:(i%15)*360,y:Math.floor(i/15)*260});}return 1})()");
    await cdp.sleep(800);
    await ev("KanvazCanvas.zoomFit()"); await cdp.sleep(600);
  }
  async function frames(label, action) {
    await ev("window.__ft=[];window.__last=performance.now();window.__go=true;(function loop(){if(!window.__go)return;var n=performance.now();window.__ft.push(n-window.__last);window.__last=n;requestAnimationFrame(loop)})();1");
    await action();
    await ev("window.__go=false;1");
    var ft = await ev("window.__ft.slice(2)");
    ft.sort(function(a, b) { return a - b; });
    var avg = ft.reduce(function(a, b) { return a + b; }, 0) / (ft.length || 1);
    return { frames: ft.length, avgMs: +avg.toFixed(1), p95Ms: +(ft[Math.floor(ft.length * 0.95)] || 0).toFixed(1), worstMs: +(ft[ft.length - 1] || 0).toFixed(1), fps: +(1000 / avg).toFixed(0) };
  }
  for (var n of [250]) {
    await fill(n);
    var cc = await ev("(function(){var r=document.getElementById('canvas-container').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    out['cards ' + n + ' zoom'] = await frames('zoom', async function() {
      for (var i = 0; i < 24; i++) { await ev("document.getElementById('canvas-container').dispatchEvent(new WheelEvent('wheel',{deltaY:" + (i % 2 ? 120 : -120) + ",clientX:" + cc[0] + ",clientY:" + cc[1] + ",bubbles:true,cancelable:true}))"); await cdp.sleep(16); }
    });
    await ev("KanvazUI_Extended.updateSettings({cardShadows:false})"); await cdp.sleep(300);
    out['cards 250 zoom, card shadows off'] = await frames('zoom', async function() {
      for (var i = 0; i < 24; i++) { await ev("document.getElementById('canvas-container').dispatchEvent(new WheelEvent('wheel',{deltaY:" + (i % 2 ? 120 : -120) + ",clientX:" + cc[0] + ",clientY:" + cc[1] + ",bubbles:true,cancelable:true}))"); await cdp.sleep(16); }
    });
    await ev("KanvazUI_Extended.updateSettings({cardShadows:true})"); await cdp.sleep(300);
    out['cards ' + n + ' pan'] = await frames('pan', async function() {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cc[0], y: cc[1] });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cc[0], y: cc[1], button: 'middle', clickCount: 1, buttons: 4 });
      for (var i = 0; i < 40; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cc[0] + i * 6, y: cc[1] + (i % 10) * 3, button: 'middle', buttons: 4 }); await cdp.sleep(10); }
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cc[0] + 240, y: cc[1], button: 'middle', clickCount: 1 });
    });
  }
  var m = await cdp.send('Performance.getMetrics').catch(function() { return null; });
  out.dom = await ev("document.getElementsByTagName('*').length");
  out.heapMB = await ev("performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null");
  out.shadowElements = await ev("[].filter.call(document.querySelectorAll('*'),function(e){return getComputedStyle(e).boxShadow!=='none'}).length");
  await ev("KanvazCards.clearAll()");
  console.log(JSON.stringify(out, null, 1));
  return out;
};
