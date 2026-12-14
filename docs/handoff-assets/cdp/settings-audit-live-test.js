/* Drives the Settings window the way a person does: every switch on and off, every segmented choice and back, and checks the screen
   returns to what it was. Then every theme with and without high contrast: screenshots and a text contrast sweep.
   Run on a fresh profile: CDP_PORT=9374 CDP_TIMEOUT=600000 node run.js settings-audit-live-test.js */
module.exports = async function(cdp) {
  async function ev(c) { return cdp.eval(c); }
  var fs = require('fs');
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("window.__err=[];window.addEventListener('error',function(e){__err.push(e.message)});1");
  await ev("KanvazCards.clearAll(); KanvazCards.createNote(200,200); KanvazCards.createTextCard(500,200); KanvazCards.createNote(200,450); KanvazCards.deselectAll(); document.activeElement&&document.activeElement.blur(); 1"); await cdp.sleep(600);
  /* what the app looks like, leaving out the Settings window itself and toasts */
  var snapJs = "(function(){var o={};var all=document.querySelectorAll('html,body,#app,#titlebar,#statusbar,#side-panel-rail,#side-panel,#island,#island button,#canvas-container,#canvas-grid,.card,.card-bar,#minimap-wrap,#task-widget,#titlebar button,#side-panel-rail button');for(var i=0;i<all.length;i++){var e=all[i],r=e.getBoundingClientRect(),c=getComputedStyle(e);o[i+' '+(e.id||String(e.className).split(' ')[0]||e.tagName)]=[Math.round(r.width),Math.round(r.height),Math.round(r.left),Math.round(r.top),c.backgroundColor,c.color,c.fontSize,c.borderRadius,c.display,c.boxShadow.slice(0,30),c.fontFamily.slice(0,20)].join(' ')}var h=document.documentElement;o.attr=[].map.call(h.attributes,function(a){return a.name+'='+a.value}).sort().join(';')+' | '+document.body.className.split(' ').sort().join('.');return JSON.stringify(o)})()";
  async function snap() { await cdp.sleep(700); return JSON.parse(await ev(snapJs)); }
  function diff(a, b) { var d = [], k; for (k in a) if (a[k] !== b[k]) d.push(k + ': ' + a[k] + ' => ' + b[k]); for (k in b) if (!(k in a)) d.push(k + ' appeared'); return d; }
  var settingsNow = "JSON.stringify(KanvazUI_Extended.getSettings(),function(k,v){return k==='penTabletPrev'?undefined:v})";
  await ev("KanvazCommands.runCommand('core.openSettings',{}); 1"); await cdp.sleep(1200);
  var groups = JSON.parse(await ev("JSON.stringify([].map.call(document.querySelectorAll('.sw-win .sw-rb'),function(b){return b.textContent.trim().replace(/\\s*\\d+$/,'')}))"));
  console.log('groups', groups.join(' | '));
  var bad = [], count = 0; var push = bad.push.bind(bad); bad.push = function(x) { console.log('FLAG', x); return push(x); };
  async function openGroup(i) { await ev("(function(){var b=document.querySelectorAll('.sw-win .sw-rb')[" + i + "];if(b)b.click();return 1})()"); await cdp.sleep(500); }
  var SKIP = /always on top|title bar|show home|check for|open folder|uninstall|repair|reset|developer|background/i;
  for (var g = 0; g < groups.length; g++) {
    await openGroup(g);
    var controls = JSON.parse(await ev("JSON.stringify([].map.call(document.querySelectorAll('.sw-win .sw-switch, .sw-win .sw-seg'),function(c,i){return {i:i,kind:c.classList.contains('sw-switch')?'switch':'seg',label:c.getAttribute('aria-label'),n:c.querySelectorAll('button').length}}))"));
    for (var ci = 0; ci < controls.length; ci++) {
      var c = controls[ci], where = groups[g] + ' / ' + c.label;
      if (SKIP.test(c.label || '')) continue;
      var find = "[].filter.call(document.querySelectorAll('.sw-win .sw-switch, .sw-win .sw-seg'),function(n){return n.getAttribute('aria-label')===" + JSON.stringify(c.label) + "})[0]";
      if (!(await ev("!!" + find))) continue;
      await openGroup(g);
      var s0 = await snap(), set0 = await ev(settingsNow); await ev("__err.length=0;1");
      count++;
      var changed = false;
      if (c.kind === 'switch') {
        await ev(find + ".click(); 1"); await cdp.sleep(600);
        if ((await ev(settingsNow)) !== set0) changed = true;
        await ev(find + " && " + find + ".click(); 1");
      } else {
        var cur = await ev("(function(){var b=" + find + ".querySelectorAll('button');for(var i=0;i<b.length;i++)if(b[i].classList.contains('on'))return i;return -1})()");
        for (var o = 0; o < c.n; o++) {
          if (o === cur) continue;
          await ev("(function(){var n=" + find + ";var b=n&&n.querySelectorAll('button')[" + o + "];if(b)b.click();return 1})()"); await cdp.sleep(450);
          if ((await ev(settingsNow)) !== set0) changed = true;
        }
        if (cur >= 0) await ev("(function(){var n=" + find + ";var b=n&&n.querySelectorAll('button')[" + cur + "];if(b)b.click();return 1})()");
      }
      await cdp.sleep(300);
      var s1 = await snap(), set1 = await ev(settingsNow), errs = JSON.parse(await ev("JSON.stringify(__err)"));
      var d = diff(s0, s1);
      if (errs.length) bad.push(where + ' ERROR ' + errs.join('|').slice(0, 150));
      if (!changed) bad.push(where + ' DOES NOTHING (setting never changed)');
      if (set1 !== set0) { var A = JSON.parse(set0), B = JSON.parse(set1), keys = []; for (var k in B) if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) keys.push(k + ':' + JSON.stringify(A[k]) + '->' + JSON.stringify(B[k])); bad.push(where + ' SETTINGS NOT RESTORED ' + keys.join(', ').slice(0, 200)); await ev("KanvazUI_Extended.updateSettings(JSON.parse(" + JSON.stringify(set0) + ")); 1"); }
      else if (d.length) bad.push(where + ' SCREEN NOT RESTORED (' + d.length + ') ' + d.slice(0, 3).join(' ;; ').slice(0, 300));
    }
    console.log('group', groups[g], 'controls so far', count, 'flagged', bad.length);
  }
  /* themes: screenshots and contrast */
  var contrastJs = "(function(){function rgb(s){var m=s.match(/[\\d.]+/g);return m?{r:+m[0],g:+m[1],b:+m[2],a:m.length>3?+m[3]:1}:null}function lum(c){function f(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b)}function bg(e){var st=[];while(e&&e.nodeType===1){var c=rgb(getComputedStyle(e).backgroundColor);if(c&&c.a>0){st.push(c);if(c.a>=1)break}e=e.parentElement}var out={r:128,g:128,b:128};if(st.length){out=st.pop();while(st.length){var t=st.pop();out={r:t.r*t.a+out.r*(1-t.a),g:t.g*t.a+out.g*(1-t.a),b:t.b*t.a+out.b*(1-t.a)}}}return out}var bad=[];var all=document.querySelectorAll('body *');for(var i=0;i<all.length;i++){var e=all[i];var own='';for(var j=0;j<e.childNodes.length;j++)if(e.childNodes[j].nodeType===3)own+=e.childNodes[j].textContent;own=own.trim();if(!own||own.length<2)continue;var r=e.getBoundingClientRect();if(!r.width||!r.height||r.top>innerHeight||r.left>innerWidth)continue;var cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0||e.disabled)continue;var p=e,hidden=false;while(p&&p.nodeType===1){if(+getComputedStyle(p).opacity<0.6){hidden=true;break}p=p.parentElement}if(hidden)continue;var f=rgb(cs.color),b=bg(e);if(!f)continue;var L1=lum(f),L2=lum(b),ratio=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);if(ratio<3)bad.push(Math.round(ratio*10)/10+' '+(e.id||String(e.className).split(' ')[0]||e.tagName)+' \"'+own.slice(0,28)+'\"')}return JSON.stringify(bad)})()";
  var themes = ['dark', 'light'];
  for (var t = 0; t < themes.length; t++) {
    for (var hc = 0; hc < 2; hc++) {
      await ev("KanvazUI_Extended.updateSettings({theme:'" + themes[t] + "',highContrast:" + (hc === 1) + "}); 1"); await cdp.sleep(1200);
      var tag = themes[t] + (hc ? '-contrast' : '');
      var look = JSON.parse(await ev("JSON.stringify({attr:document.documentElement.getAttribute('data-theme'),app:getComputedStyle(document.getElementById('app')).backgroundColor,canvas:getComputedStyle(document.getElementById('canvas-container')).backgroundColor,card:getComputedStyle(document.querySelector('.card')).backgroundColor,win:(document.querySelector('.sw-win')?getComputedStyle(document.querySelector('.sw-win')).backgroundColor:''),island:getComputedStyle(document.getElementById('island')).backgroundColor,status:getComputedStyle(document.getElementById('statusbar')).backgroundColor,rail:getComputedStyle(document.getElementById('side-panel-rail')).backgroundColor,title:getComputedStyle(document.getElementById('titlebar')).backgroundColor})"));
      console.log(tag, JSON.stringify(look));
      await cdp.shot(__dirname + '/_theme-' + tag + '.png');
      for (var g2 = 0; g2 < groups.length; g2++) {
        await openGroup(g2);
        JSON.parse(await ev(contrastJs)).forEach(function(x) { var line = tag + ' LOW CONTRAST ' + x; if (bad.indexOf(line) === -1) bad.push(line); });
      }
    }
  }
  fs.writeFileSync(__dirname + '/settings-audit-result.txt', 'controls ' + count + '\n' + bad.join('\n') + '\n');
  console.log('controls', count, 'flagged', bad.length);
};
