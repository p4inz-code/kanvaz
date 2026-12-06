/* p4inz rule 1 audit: lists every operating-system control that is visible on screen in the main panels. Run: CDP_PORT=9334 node run.js rules-native-live-audit.js */
module.exports = async function(cdp) {
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  var scan = "(function(){var out=[];var q='select,input[type=range],input[type=color],input[type=checkbox],input[type=radio],input[type=date],input[type=time],input[type=file],progress,meter,details,dialog';[].forEach.call(document.querySelectorAll(q),function(e){var r=e.getBoundingClientRect();var vis=r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).opacity!=='0';var cs=getComputedStyle(e);var native=!(cs.appearance==='none'||cs.webkitAppearance==='none');if(vis&&native)out.push(e.tagName+'['+(e.type||'')+'] '+(e.className||e.id||'').toString().slice(0,40));});return out})()";
  var found = {};
  async function pass(label) { var r = await ev(scan); r.forEach(function(x) { found[label + ' :: ' + x] = 1; }); }
  var ids = ['rail-boards', 'rail-properties', 'rail-layers', 'rail-tasks'];
  await ev("KanvazCards.createNote(100,100);KanvazCards.createFrame&&KanvazCards.createFrame(500,100);1"); await cdp.sleep(400);
  for (var i = 0; i < ids.length; i++) { await ev("document.getElementById('" + ids[i] + "').click()"); await cdp.sleep(400); await pass(ids[i]); }
  await ev("(function(){var a=Object.keys(KanvazCards.getAll());KanvazCards.selectCard(a[0]);return 1})()"); await cdp.sleep(300);
  await ev("document.getElementById('rail-properties').click()"); await cdp.sleep(500); await pass('properties (note selected)');
  await ev("KanvazSettingsWindow.open()"); await cdp.sleep(500);
  var groups = await ev("KanvazSettingsWindow.groups().map(function(g){return g.id})");
  for (var g = 0; g < groups.length; g++) { await ev("KanvazSettingsWindow.open('" + groups[g] + "')"); await cdp.sleep(350); await pass('settings:' + groups[g]); }
  await ev("KanvazSettingsWindow.close()");
  await ev("KanvazUI.confirmExternalLink('https://example.com')"); await cdp.sleep(300); await pass('link warning'); await ev("KanvazUI.closeDialog()");
  var keys = Object.keys(found);
  console.log(keys.length ? 'NATIVE CONTROLS ON SCREEN:\n' + keys.join('\n') : 'none found in the scanned screens');
  return { native: keys.length };
};
