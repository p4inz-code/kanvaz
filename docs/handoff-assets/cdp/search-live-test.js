/* Search finds text inside cards; the Welcome back dialog uses the island look. Run: CDP_PORT=9334 node run.js search-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0, T = 'C:/Users/Admin/AppData/Local/Temp/';
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();KanvazCards.clearAll();return 1})()");
  var ids = await ev("(function(){var a=KanvazCards.createNote(100,100).id,b=KanvazCards.createNote(500,100).id,c=KanvazCards.createTextCard(900,100).id;KanvazCards.updateCardData(a,{text:'Match the rim light to shot 12'});KanvazCards.updateCardData(b,{text:'Send the board to the supervisor'});KanvazCards.updateCardData(c,{text:'Teal shadows and haze'});return [a,b,c]})()");
  await ev("KanvazCanvas.zoomFit()"); await cdp.sleep(400);
  await ev("KanvazCards.deselectAll&&KanvazCards.deselectAll(); document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); 1");
  await ev("KanvazApp.showSearchBar(); 1"); await cdp.sleep(500);
  var input = await ev("(document.querySelector('#search-bar input')||{}).tagName");
  check('the search bar opens', input === 'INPUT', input);
  async function type(q) { await ev("var i=document.querySelector('#search-bar input');i.focus();i.value=" + JSON.stringify(q) + ";i.dispatchEvent(new Event('input',{bubbles:true}));1"); await cdp.sleep(350); }
  async function dimmed() { return ev("(function(){var o={};" + JSON.stringify(ids) + ".forEach(function(i){o[i]=document.getElementById(i).style.opacity===''?'on':'dim'});return o})()"); }
  await type('rim light');
  var d = await dimmed();
  check('"rim light" finds the note that says it (its name is just Note)', d[ids[0]] === 'on' && d[ids[1]] === 'dim' && d[ids[2]] === 'dim', JSON.stringify(d));
  await type('supervisor board');
  d = await dimmed(); check('two words, any order, both must be on the card', d[ids[1]] === 'on' && d[ids[0]] === 'dim', JSON.stringify(d));
  await type('haze');
  d = await dimmed(); check('text cards are searched too', d[ids[2]] === 'on' && d[ids[0]] === 'dim', JSON.stringify(d));
  await type('note');
  d = await dimmed(); check('the type still matches (note finds both notes)', d[ids[0]] === 'on' && d[ids[1]] === 'on', JSON.stringify(d));
  await type('zzzz');
  d = await dimmed(); check('nothing matches nonsense', d[ids[0]] === 'dim' && d[ids[1]] === 'dim' && d[ids[2]] === 'dim', JSON.stringify(d));
  await cdp.shot(T + 's-search.png');
  await type('');
  /* Welcome back dialog */
  for (var th of [['dark', false], ['light', false], ['dark', true]]) {
    await ev("KanvazUI_Extended.updateSettings({theme:'" + th[0] + "',highContrast:" + th[1] + "})"); await cdp.sleep(400);
    await ev("KanvazUI.showDialog('Welcome back','Kanvaz closed unexpectedly, but your work was kept. It has 1 board and 9 cards, saved 5 minutes ago. Nothing is lost. Restore it?',[{label:'Restore',cls:'primary',action:function(){}},{label:'Discard',cls:'danger',action:function(){}}])"); await cdp.sleep(450);
    var s = await ev("(function(){var b=document.getElementById('dialog-box');var c=getComputedStyle(b);return [c.borderTopLeftRadius,c.borderTopRightRadius,c.boxShadow!=='none']})()");
    check('Welcome back, ' + th[0] + (th[1] ? ' high contrast' : '') + ': sharp top-left corner and a shadow (or outline in high contrast)', s[0] === '0px' && s[1] !== '0px' && (th[1] || s[2]), JSON.stringify(s));
    await cdp.shot(T + 's-welcome-' + th[0] + (th[1] ? '-hc' : '') + '.png');
    await ev("KanvazUI.closeDialog()");
  }
  await ev("KanvazUI_Extended.updateSettings({theme:'dark',highContrast:false})");
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
