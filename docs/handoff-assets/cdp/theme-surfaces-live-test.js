/* Opens each surface and looks for large light patches in the dark themes and dark patches in the light ones, switching the theme
   while the surface is open, which is how a person does it. Run: CDP_PORT=9374 node run.js theme-surfaces-live-test.js */
module.exports = async function(cdp) {
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazUI_Extended.updateSettings({theme:'light',highContrast:false,contextStyle:'list'}); KanvazCards.clearAll(); KanvazCards.createNote(300,250); KanvazCards.createTextCard(600,250); 1"); await cdp.sleep(900);
  var scan = "(function(mode){function rgb(s){var m=s.match(/[\\d.]+/g);return m?[+m[0],+m[1],+m[2],m.length>3?+m[3]:1]:null}var out=[];var all=document.querySelectorAll('body *');for(var i=0;i<all.length;i++){var e=all[i];if(e.tagName==='CANVAS'||e.tagName==='IMG'||e.tagName==='VIDEO'||e.closest('.card-color,.kz-cp,#kz-colorpicker,.rt-pop,.sw-dot,.ab-shot,.sw-preview'))continue;var r=e.getBoundingClientRect();if(r.width*r.height<1500||r.bottom<0||r.top>innerHeight)continue;var c=getComputedStyle(e);if(c.visibility==='hidden'||c.display==='none')continue;var p=e,op=1;while(p&&p.nodeType===1){op*=+getComputedStyle(p).opacity;p=p.parentElement}if(op<0.5)continue;var b=rgb(c.backgroundColor);if(!b||b[3]<0.6)continue;var l=(0.2126*b[0]+0.7152*b[1]+0.0722*b[2])/255;if((mode==='dark'&&l>0.72)||(mode==='light'&&l<0.25)){if(/primary|accent|active|on\\b|sw-on|btn-/.test(e.className+''))continue;out.push((e.id||String(e.className).slice(0,40)||e.tagName)+' '+c.backgroundColor+' '+Math.round(r.width)+'x'+Math.round(r.height))}}return JSON.stringify(out.slice(0,8))})";
  var surfaces = [
    ['board', "1"],
    ['list menu', "(function(){var c=document.getElementById('canvas-container');c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:700,clientY:500}));return 1})()"],
    ['dialog', "KanvazUI.showDialog('Save your changes?','This board has changes that are not saved yet.',[{label:'Save',cls:'primary'},{label:'Do not save',cls:'danger'},{label:'Cancel',cls:''}]); 1"],
    ['settings', "KanvazCommands.runCommand('core.openSettings',{}); 1"],
    ['home', "KanvazCommands.runCommand('core.home',{}); 1"],
    ['about', "KanvazCommands.runCommand('core.about',{}); 1"],
    ['shortcuts', "KanvazUI.showShortcuts(); 1"],
    ['palette', "KanvazCommands.runCommand('core.commandPalette',{}); 1"],
    ['properties', "KanvazCards.selectCard(Object.keys(KanvazCards.getAll())[0]); KanvazSidePanel.showSection('properties'); 1"],
    ['layers', "KanvazSidePanel.showSection('layers'); 1"],
    ['tasks', "KanvazSidePanel.showSection('tasks'); 1"],
    ['draw bar', "KanvazScratchBoard.setTool('rect'); 1"],
    ['map view', "KanvazCommands.runCommand('core.toggleMapView',{}); 1"],
    ['help menu', "document.getElementById('btn-help').click(); 1"],
    ['account', "document.getElementById('btn-account').click(); 1"]
  ];
  var bad = [];
  var modes = [['dark', false], ['light', false], ['dark', true], ['light', true]];
  for (var s = 0; s < surfaces.length; s++) {
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(3500);
    await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
    await ev("KanvazUI_Extended.updateSettings({theme:'light',highContrast:false,contextStyle:'list'}); KanvazCards.clearAll(); KanvazCards.createNote(300,250); 1"); await cdp.sleep(900);
    var opened = await ev("(function(){try{" + surfaces[s][1].replace(/; 1$/, '') + ";return 'ok'}catch(e){return e.message}})()");
    if (opened !== 'ok') { bad.push(surfaces[s][0] + ' could not open: ' + opened); continue; }
    await cdp.sleep(900);
    for (var m = 0; m < modes.length; m++) {
      await ev("KanvazUI_Extended.updateSettings({theme:'" + modes[m][0] + "',highContrast:" + modes[m][1] + "}); 1"); await cdp.sleep(900);
      var found = JSON.parse(await ev(scan + "('" + modes[m][0] + "')"));
      if (found.length) { bad.push(surfaces[s][0] + ' in ' + modes[m].join('-') + ': ' + found.slice(0, 4).join(' ; ')); }
      if (modes[m][0] === 'dark' && !modes[m][1]) await cdp.shot(__dirname + '/_surf-' + surfaces[s][0].replace(/ /g, '_') + '.png');
    }
  }
  bad.forEach(function(x) { console.log('FLAG', x); });
  console.log('surfaces', surfaces.length, 'flagged', bad.length);
};
