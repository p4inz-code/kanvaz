/* Issue 55: the New text slot of the right-click wheel must create a text card that stays. Run: CDP_PORT=9353 node run.js radial-text-live-test.js */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });   /* the app window may not have OS focus while a test runs */
  async function m(t, x, y, o) { return cdp.send('Input.dispatchMouseEvent', Object.assign({ type: t, x: x, y: y, button: 'none', buttons: 0 }, o || {})); }
  await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var s=document.getElementById('startup-screen');if(s)s.remove();var f=document.getElementById('first-run');if(f)f.remove();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazUI_Extended.updateSettings({contextStyle:'radial',radialDesign:'pie',radialSize:100,radialWheels:null,taskWidget:{show:false}}); KanvazCanvas.zoomReset(); 1"); await cdp.sleep(400);
  var before = await ev("Object.keys(KanvazCards.getAll()).length");
  // open the wheel with a real right click on the empty board, then click the slot labelled New text
  await m('mouseMoved', 700, 450); await m('mousePressed', 700, 450, { button: 'right', buttons: 2, clickCount: 1 }); await cdp.sleep(120); await m('mouseReleased', 700, 450, { button: 'right', buttons: 0, clickCount: 1 });
  await cdp.sleep(600);
  var open = await ev("!!document.getElementById('radial-menu') && document.getElementById('radial-menu').getBoundingClientRect().width>0");
  check('the wheel opens on a right click', open);
  var slot = JSON.parse(await ev("(function(){var ns=document.querySelectorAll('#radial-menu [data-k]');var hit=null;for(var i=0;i<ns.length;i++){if(ns[i].getAttribute('data-k')==='newText'||ns[i].getAttribute('data-k')==='1'){hit=ns[i];}}if(!hit)return JSON.stringify({keys:[].map.call(ns,function(n){return n.getAttribute('data-k')})});var r=hit.getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2})})()"));
  if (slot.keys) { console.log('data-k values', slot.keys.join(',')); slot = null; }
  check('the wheel has a New text slot', !!slot, 'labels: ' + await ev("[].map.call(document.querySelectorAll('#radial-menu text'),function(n){return n.textContent}).join('|')"));
  if (slot) {
    await m('mouseMoved', slot.x, slot.y); await cdp.sleep(150);
    await m('mousePressed', slot.x, slot.y, { button: 'left', buttons: 1, clickCount: 1 }); await cdp.sleep(80);
    await m('mouseReleased', slot.x, slot.y, { button: 'left', buttons: 0, clickCount: 1 });
    await cdp.sleep(900);
    var after = await ev("Object.keys(KanvazCards.getAll()).filter(function(k){return KanvazCards.getAll()[k].type==='text'}).length");
    check('clicking New text leaves a text card on the board', after === 1, 'text cards: ' + after);
    var focus = await ev("!!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.rich-body'))");
    check('the cursor is in the new text card', focus);
  }
  console.log('pass', pass, 'fail', fail);
};
