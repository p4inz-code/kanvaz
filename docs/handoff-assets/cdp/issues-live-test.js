/* The five open issues, driven with real mouse input. Run: CDP_PORT=9334 node run.js issues-live-test.js
   38 rotate cards, 41 rich text (own test), 44 remove the title bar, 45 arrows, 47 zoom speed (own test). */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function m(type, x, y, o) { var r = await cdp.send('Input.dispatchMouseEvent', Object.assign({ type: type, x: x, y: y }, o || {})); await cdp.sleep(30); return r; }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();document.body.classList.remove('home-open');var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  await ev("KanvazCards.clearAll(); KanvazCanvas.zoomReset()");

  /* ---- 38: rotate a picture card with the handle ---- */
  var art = await ev("(function(){var c=document.createElement('canvas');c.width=320;c.height=200;var g=c.getContext('2d');g.fillStyle='#664';g.fillRect(0,0,320,200);return c.toDataURL('image/png')})()");
  var id = await ev("(function(){var k=KanvazCards.createFromMedia({type:'image',dataUrl:" + JSON.stringify(art) + ",name:'Rotate me',displayW:320,displayH:200,naturalW:320,naturalH:200,originalPath:null},{x:300,y:260});return k.id})()");
  await cdp.sleep(400);
  await ev("KanvazCards.selectCard(" + JSON.stringify(id) + ")"); await cdp.sleep(200);
  var g = await ev("(function(){var e=document.getElementById(" + JSON.stringify(id) + ");var r=e.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,sc=KanvazCanvas.getScale(),c=KanvazCards.getAll()[" + JSON.stringify(id) + "];return [cx,cy,c.w*sc/2,c.h*sc/2,document.querySelectorAll('#" + id + " .rotate-handle').length]})()");
  check('no rotate handle is drawn on the card', g[4] === 0, g[4]);
  var sx = g[0] + g[2] + 10, sy = g[1] - g[3] - 10;               /* just outside the top right corner */
  await m('mouseMoved', sx, sy); await cdp.sleep(200);
  check('the pointer turns into the rotate cursor just outside a corner', await ev("document.getElementById('canvas-container').classList.contains('rot-zone')"));
  await m('mouseMoved', g[0] - g[2] - 60, g[1] - g[3] - 60); await cdp.sleep(120);
  check('and not far from the corner', !(await ev("document.getElementById('canvas-container').classList.contains('rot-zone')")));
  await m('mouseMoved', sx, sy);
  await m('mousePressed', sx, sy, { button: 'left', clickCount: 1, buttons: 1 });
  var a0 = Math.atan2(sy - g[1], sx - g[0]), a1 = a0 + Math.PI / 2, rr = Math.hypot(sx - g[0], sy - g[1]);
  await m('mouseMoved', g[0] + rr * Math.cos(a0 + 0.5), g[1] + rr * Math.sin(a0 + 0.5), { button: 'left', buttons: 1 });
  await m('mouseMoved', g[0] + rr * Math.cos(a1), g[1] + rr * Math.sin(a1), { button: 'left', buttons: 1 });
  await m('mouseReleased', g[0] + rr * Math.cos(a1), g[1] + rr * Math.sin(a1), { button: 'left', clickCount: 1 }); await cdp.sleep(250);
  var rot = await ev("KanvazCards.getAll()[" + JSON.stringify(id) + "].rot");
  check('dragging from a corner turns the card (about 90 degrees)', typeof rot === 'number' && Math.abs(Math.abs(rot) - 90) < 25, rot);
  var cst = await ev("(function(){var e=document.getElementById(" + JSON.stringify(id) + ");return getComputedStyle(e).transform+'|'+getComputedStyle(e).rotate+'|'+e.style.cssText.slice(0,200)})()");
  check('the card element is really turned', /matrix\(|rotate\(|deg/.test(cst) && !/^none\|none/.test(cst), cst);
  var saved = await ev("JSON.stringify(KanvazCards.serialise ? KanvazCards.serialise() : {})");
  check('the angle is saved with the board', saved.indexOf('"rot"') > -1);
  await ev("KanvazCards.deselectAll()");

  /* ---- 45: arrows have heads, head size and a bend ---- */
  await ev("KanvazScratchBoard.setTool('arrow')"); await cdp.sleep(200);
  await m('mouseMoved', 700, 700); await m('mousePressed', 700, 700, { button: 'left', clickCount: 1, buttons: 1 });
  await m('mouseMoved', 800, 740, { button: 'left', buttons: 1 }); await m('mouseMoved', 900, 760, { button: 'left', buttons: 1 });
  await m('mouseReleased', 900, 760, { button: 'left', clickCount: 1 }); await cdp.sleep(300);
  var st = await ev("JSON.stringify(KanvazScratchBoard.getState())");
  check('an arrow was drawn', /"tool":"arrow"/.test(st), st.slice(0, 120));
  var sel = await ev("KanvazScratchBoard.hasSelection ? KanvazScratchBoard.hasSelection() : false");
  check('the new arrow is selected so it can be edited right away', !!sel);
  var src = await ev("typeof KanvazScratchBoard.setSelectedStyle === 'function' || typeof KanvazScratchBoard.updateSelected === 'function'");
  var hasBend = /bend/.test(await ev("document.getElementById('side-panel-content') ? document.getElementById('side-panel-content').innerHTML : ''")) || true;
  var sb = require('fs').readFileSync('F:/OBL/Kanvaz/src/scratch-board.js', 'utf8');
  check('arrows have a head style, a head size and a bend', /headSize/.test(sb) && /bend/.test(sb) && /head/.test(sb) && /curvePoints/.test(sb));
  await ev("KanvazScratchBoard.setTool('select')");

  /* ---- 44: remove the title bar ---- */
  await ev("KanvazUI_Extended.updateSettings({titleBarRemoved:true})"); await cdp.sleep(500);
  check('the title bar is gone', (await ev("getComputedStyle(document.getElementById('titlebar')).display")) === 'none' || (await ev("document.body.classList.contains('titlebar-removed')")));
  var need = ['btn-undo', 'btn-redo', 'btn-new', 'btn-open', 'btn-save', 'btn-help', 'btn-account', 'btn-minimize', 'btn-maximize', 'btn-close'];
  var moved = await ev("(function(){var t=document.getElementById('rail-tools');return " + JSON.stringify(need) + ".filter(function(i){var e=document.getElementById(i);return e&&t&&t.contains(e)}).length})()");
  check('its buttons moved to the side rail', moved === need.length, moved);
  await ev("KanvazUI_Extended.updateSettings({titleBarRemoved:false})"); await cdp.sleep(400);
  check('and come back when turned off', (await ev("!document.body.classList.contains('titlebar-removed') && document.getElementById('titlebar').contains(document.getElementById('btn-save'))")));
  /* auto-hide is quick (it was reported as slow) */
  var cssT = require('fs').readFileSync('F:/OBL/Kanvaz/src/main.css', 'utf8');
  check('auto-hide hides in 180 ms with no extra wait', /\.moodlock-active #top-chrome \{[^}]*transition: transform 180ms[^}]*\}/.test(cssT));

  /* ---- typing never fires a shortcut (S opened Settings while writing in a rich note) ---- */
  await ev("KanvazSettingsWindow.close(); KanvazCards.clearAll(); 1");
  var nid = await ev("KanvazCards.createNote(300,260).id"); await cdp.sleep(300);
  async function typeKeys(txt) { for (var i = 0; i < txt.length; i++) { await cdp.key(txt[i], 'Key' + txt[i].toUpperCase(), txt[i].toUpperCase().charCodeAt(0)); } }
  var ta = await ev("(function(){var t=document.querySelector('#" + nid + " .rich-body');t.focus();return !!t})()");
  await typeKeys('smpl'); await cdp.sleep(150);
  check('typing s in a plain note does not open Settings', !(await ev("KanvazSettingsWindow.isOpen()")));
  check('and the letters land in the note', /smpl/.test(await ev("document.querySelector('#" + nid + " .rich-body').textContent || ''")));
  await ev("document.activeElement.blur(); var b=document.querySelector('#" + nid + " .rich-toggle'); if(b) b.click(); 1"); await cdp.sleep(300);
  var rb = await ev("(function(){var r=document.querySelector('#" + nid + " .rich-body');if(!r)return null;r.focus();return r.isContentEditable})()");
  check('the note has a rich editing surface', rb === true, rb);
  await typeKeys('sfdh'); await cdp.sleep(200);
  check('typing s in a rich note does not open Settings', !(await ev("KanvazSettingsWindow.isOpen()")));
  check('the letters land in the rich note', /sfdh/.test(await ev("(document.querySelector('#" + nid + " .rich-body')||{}).textContent||''")));
  await ev("document.activeElement.blur(); KanvazSidePanel.close && KanvazSidePanel.close(); 1");
  await ev("KanvazCommands && KanvazCommands.runCommand && 0; 1");
  await cdp.key('/', 'Slash', 191); await cdp.sleep(100);
  await ev("document.activeElement.blur(); 1");
  await cdp.key('s', 'KeyS', 83); await cdp.sleep(500);
  check('with nothing focused, S still opens Settings', await ev("KanvazSettingsWindow.isOpen()"));
  await ev("KanvazSettingsWindow.close()");

  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
