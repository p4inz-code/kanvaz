module.exports = async function(cdp) {
  async function ev(c){return cdp.eval(c)}
  await cdp.send('Performance.enable');
  await cdp.send('Network.setCacheDisabled',{cacheDisabled:true}); await cdp.send('Page.reload',{ignoreCache:true}); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  var art=await ev("(function(){var c=document.createElement('canvas');c.width=320;c.height=200;var g=c.getContext('2d');g.fillStyle='#664';g.fillRect(0,0,320,200);return c.toDataURL('image/jpeg',0.8)})()");
  await ev("KanvazCards.clearAll();(function(){for(var i=0;i<250;i++){KanvazCards.createFromMedia({type:'image',dataUrl:"+JSON.stringify(art)+",name:'C'+i,displayW:320,displayH:200,naturalW:320,naturalH:200,originalPath:null},{x:(i%15)*360,y:Math.floor(i/15)*260});}return 1})()");
  await cdp.sleep(900); await ev("KanvazCanvas.zoomFit()"); await cdp.sleep(500);
  var cc=await ev("(function(){var r=document.getElementById('canvas-container').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
  async function metrics(){var m=await cdp.send('Performance.getMetrics');var o={};m.metrics.forEach(function(x){o[x.name]=x.value});return o}
  async function run(label){
    var a=await metrics();
    var t0=Date.now();
    for(var i=0;i<24;i++){await ev("document.getElementById('canvas-container').dispatchEvent(new WheelEvent('wheel',{deltaY:"+(i%2?120:-120)+",clientX:"+cc[0]+",clientY:"+cc[1]+",bubbles:true,cancelable:true}))");await cdp.sleep(16)}
    var b=await metrics(), ms=Date.now()-t0;
    console.log(label, 'wall',ms,'ms | layout',((b.LayoutDuration-a.LayoutDuration)*1000).toFixed(0),'| style',((b.RecalcStyleDuration-a.RecalcStyleDuration)*1000).toFixed(0),'| script',((b.ScriptDuration-a.ScriptDuration)*1000).toFixed(0),'| task',((b.TaskDuration-a.TaskDuration)*1000).toFixed(0));
  }
  await run('baseline          ');
  await ev("document.getElementById('canvas-grid')&&(document.getElementById('canvas-grid').style.display='none')"); await run('grid hidden       ');
  await ev("document.getElementById('minimap-wrap')&&(document.getElementById('minimap-wrap').style.display='none')"); await run('minimap hidden    ');
  await ev("var st=document.createElement('style');st.id='px';st.textContent='.card *{animation:none!important;transition:none!important}.card{box-shadow:none!important;outline:none!important}';document.head.appendChild(st)"); await run('card fx off       ');
  await ev("[].forEach.call(document.querySelectorAll('.card-bar,.card .resize-handle,.rotate-handle'),function(e){e.style.display='none'})"); await run('bars+handles off  ');
  await ev("KanvazCards.clearAll()");
};
