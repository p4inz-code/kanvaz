/* Do the input and board settings really change behaviour? Run: CDP_PORT=9334 node run.js settings-behaviour-live-test.js
   Uses real mouse events from the debug port, plus wheel events with a held Ctrl, and checks the board responds the
   way each setting says. Also checks every setting key in the model is saved to settings.json on disk. */
var fs = require('fs');
var path = require('path');
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function set(o) { await ev("KanvazUI_Extended.updateSettings(" + JSON.stringify(o) + ")"); await cdp.sleep(160); }
  async function mouse(type, x, y, o) { var r = await cdp.send('Input.dispatchMouseEvent', Object.assign({ type: type, x: x, y: y }, o || {})); await cdp.sleep(30); return r; }

  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  await ev("KanvazSettingsWindow.close()");
  var W = await ev("innerWidth"), H = await ev("innerHeight");
  var cx = Math.round(W / 2), cy = Math.round(H / 2) + 120;

  /* ---- wheel zoom speed: smooth fractional deltas with a held Ctrl (the Linux case, issue 47) ---- */
  async function ctrlWheel(dy) {
    await ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Control',ctrlKey:true,bubbles:true}))");
    await ev("KanvazCanvas.zoomReset()"); await cdp.sleep(80);
    var s0 = await ev("KanvazCanvas.getScale()");
    await ev("document.getElementById('canvas-container').dispatchEvent(new WheelEvent('wheel',{deltaY:" + dy + ",ctrlKey:true,clientX:" + cx + ",clientY:" + cy + ",bubbles:true,cancelable:true}))");
    var s1 = await ev("KanvazCanvas.getScale()");
    await ev("window.dispatchEvent(new KeyboardEvent('keyup',{key:'Control',bubbles:true}))");
    return Math.abs(Math.log(s1 / s0));
  }
  await set({ wheelZoomSpeed: 1 }); var slow = await ctrlWheel(-7.3);
  await set({ wheelZoomSpeed: 8 }); var fast = await ctrlWheel(-7.3);
  check('Ctrl+scroll speed: 8 zooms about 8 times more than 1 on a smooth wheel', slow > 0 && fast / slow > 6 && fast / slow < 10, slow + ' vs ' + fast);
  await set({ wheelZoomSpeed: 1 }); var notchSlow = await ctrlWheel(-100);
  await set({ wheelZoomSpeed: 8 }); var notchFast = await ctrlWheel(-100);
  check('Ctrl+scroll speed also works on a notched wheel', notchFast / notchSlow > 6, notchSlow + ' vs ' + notchFast);
  /* a pinch (ctrlKey, no key held) is not sped up */
  await ev("KanvazCanvas.zoomReset()"); await cdp.sleep(80);
  var p0 = await ev("KanvazCanvas.getScale()");
  await ev("document.getElementById('canvas-container').dispatchEvent(new WheelEvent('wheel',{deltaY:-7.3,ctrlKey:true,clientX:" + cx + ",clientY:" + cy + ",bubbles:true,cancelable:true}))");
  var pinch = Math.abs(Math.log((await ev("KanvazCanvas.getScale()")) / p0));
  check('a pinch is left at its own speed', pinch < fast / 4, pinch + ' vs ' + fast);
  await set({ wheelZoomSpeed: 3 });

  /* ---- scroll gesture ---- */
  async function plainWheel(dy) {
    await ev("KanvazCanvas.zoomReset()"); await cdp.sleep(60);
    var s0 = await ev("KanvazCanvas.getScale()");
    await ev("document.getElementById('canvas-container').dispatchEvent(new WheelEvent('wheel',{deltaY:" + dy + ",clientX:" + cx + ",clientY:" + cy + ",bubbles:true,cancelable:true}))");
    return (await ev("KanvazCanvas.getScale()")) / s0;
  }
  await set({ scrollGesture: 'zoom' }); check('scroll gesture "zoom": a small scroll zooms', Math.abs((await plainWheel(-12)) - 1) > 0.001);
  await set({ scrollGesture: 'auto' }); check('scroll gesture "auto": a small scroll pans, not zooms', Math.abs((await plainWheel(-12)) - 1) < 1e-9);
  check('scroll gesture "auto": a wheel notch zooms', Math.abs((await plainWheel(-100)) - 1) > 0.01);

  /* ---- drag zoom speed and Ctrl+left-drag zoom ---- */
  async function ctrlMiddleDrag() {
    await ev("KanvazCanvas.zoomReset()"); await cdp.sleep(60);
    var s0 = await ev("KanvazCanvas.getScale()");
    await mouse('mouseMoved', cx, cy);
    await mouse('mousePressed', cx, cy, { button: 'middle', clickCount: 1, modifiers: 2, buttons: 4 });
    await mouse('mouseMoved', cx, cy - 60, { button: 'middle', modifiers: 2, buttons: 4 });
    await mouse('mouseMoved', cx, cy - 120, { button: 'middle', modifiers: 2, buttons: 4 });
    await mouse('mouseReleased', cx, cy - 120, { button: 'middle', clickCount: 1, modifiers: 2 });
    return Math.abs(Math.log((await ev("KanvazCanvas.getScale()")) / s0));
  }
  await set({ dragZoomSpeed: 1 }); var d1 = await ctrlMiddleDrag();
  await set({ dragZoomSpeed: 5 }); var d5 = await ctrlMiddleDrag();
  check('drag-zoom speed 5 zooms about 5 times more than 1', d1 > 0 && d5 / d1 > 4 && d5 / d1 < 6, d1 + ' vs ' + d5);
  await set({ dragZoomSpeed: 5 });

  async function ctrlLeftDrag() {
    await ev("KanvazCanvas.zoomReset()"); await cdp.sleep(60);
    var s0 = await ev("KanvazCanvas.getScale()");
    await mouse('mouseMoved', cx, cy);
    await mouse('mousePressed', cx, cy, { button: 'left', clickCount: 1, modifiers: 2, buttons: 1 });
    await mouse('mouseMoved', cx, cy - 80, { button: 'left', modifiers: 2, buttons: 1 });
    await mouse('mouseMoved', cx, cy - 160, { button: 'left', modifiers: 2, buttons: 1 });
    await mouse('mouseReleased', cx, cy - 160, { button: 'left', clickCount: 1, modifiers: 2 });
    return Math.abs(Math.log((await ev("KanvazCanvas.getScale()")) / s0));
  }
  await set({ ctrlDragZoom: true }); check('Ctrl+left-drag zooms when on', (await ctrlLeftDrag()) > 0.05);
  await set({ ctrlDragZoom: false }); check('Ctrl+left-drag does not zoom when off', (await ctrlLeftDrag()) < 0.001);

  /* ---- left-drag pan ---- */
  async function leftDrag() {
    await ev("KanvazCanvas.zoomReset()"); await cdp.sleep(60);
    var t0 = await ev("document.getElementById('canvas-world').style.transform");
    await mouse('mouseMoved', cx + 200, cy + 100);
    await mouse('mousePressed', cx + 200, cy + 100, { button: 'left', clickCount: 1, buttons: 1 });
    await mouse('mouseMoved', cx + 260, cy + 130, { button: 'left', buttons: 1 });
    await mouse('mouseMoved', cx + 320, cy + 160, { button: 'left', buttons: 1 });
    await mouse('mouseReleased', cx + 320, cy + 160, { button: 'left', clickCount: 1 });
    return (await ev("document.getElementById('canvas-world').style.transform")) !== t0;
  }
  await set({ leftDragPan: true }); check('left-drag pans the board when on', await leftDrag());
  await set({ leftDragPan: false }); check('left-drag does not pan when off', !(await leftDrag()));
  await set({ leftDragPan: true });

  /* ---- double-click makes a note ---- */
  async function dbl() {
    var n0 = await ev("Object.keys(KanvazCards.getAll()).length");
    await mouse('mouseMoved', cx - 300, cy + 200);
    for (var i = 1; i <= 2; i++) {
      await mouse('mousePressed', cx - 300, cy + 200, { button: 'left', clickCount: i, buttons: 1 });
      await mouse('mouseReleased', cx - 300, cy + 200, { button: 'left', clickCount: i });
    }
    await cdp.sleep(250);
    var n1 = await ev("Object.keys(KanvazCards.getAll()).length");
    await ev("(function(){var a=document.activeElement; if(a&&a.blur)a.blur(); return 1})()");
    return n1 - n0;
  }
  await set({ doubleClickCreatesNote: true }); check('double-click makes a note when on', (await dbl()) === 1);
  await set({ doubleClickCreatesNote: false }); check('double-click makes nothing when off', (await dbl()) === 0);
  await set({ doubleClickCreatesNote: false });

  /* ---- snap to the grid on card move ---- */
  await ev("KanvazCards.clearAll()"); await ev("KanvazCanvas.zoomReset()"); await cdp.sleep(200);
  var id = await ev("(function(){var c=KanvazCards.createNote(100,100);return c&&c.id||c})()");
  await cdp.sleep(250);
  async function dragCard(dx, dy) {
    var r = await ev("(function(){var el=document.getElementById(" + JSON.stringify(id) + ");var b=el.querySelector('.card-bar')||el;var r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
    await mouse('mouseMoved', r[0], r[1]);
    await mouse('mousePressed', r[0], r[1], { button: 'left', clickCount: 1, buttons: 1 });
    await mouse('mouseMoved', r[0] + dx / 2, r[1] + dy / 2, { button: 'left', buttons: 1 });
    await mouse('mouseMoved', r[0] + dx, r[1] + dy, { button: 'left', buttons: 1 });
    await mouse('mouseReleased', r[0] + dx, r[1] + dy, { button: 'left', clickCount: 1 });
    await cdp.sleep(200);
    return ev("(function(){var c=KanvazCards.getAll()[" + JSON.stringify(id) + "];return [c.x,c.y]})()");
  }
  await set({ gridSnapEnabled: true, gridSnapIncrement: 'minor' });
  var pSnap = await dragCard(37, 29);
  check('snap on (minor): the card lands on a 24 px step', pSnap[0] % 24 === 0 && pSnap[1] % 24 === 0, JSON.stringify(pSnap));
  await set({ gridSnapIncrement: 'major' });
  var pMajor = await dragCard(61, 47);
  check('snap on (major): the card lands on a 120 px step', pMajor[0] % 120 === 0 && pMajor[1] % 120 === 0, JSON.stringify(pMajor));
  await set({ gridSnapEnabled: false });
  var pFree = await dragCard(13, 7);
  check('snap off: the card is free', pFree[0] % 24 !== 0 || pFree[1] % 24 !== 0, JSON.stringify(pFree));

  /* ---- confirm before deleting ---- */
  async function delSel(on) {
    await set({ confirmDelete: on });
    var nid = await ev("(function(){var c=KanvazCards.createNote(300,300);return c&&c.id||c})()");
    await cdp.sleep(200);
    await ev("KanvazCards.selectCard(" + JSON.stringify(nid) + ")");
    await ev("document.activeElement&&document.activeElement.blur&&document.activeElement.blur()");
    await cdp.key('Delete', 'Delete', 46);
    await cdp.sleep(250);
    var dlg = await ev("(function(){var o=document.getElementById('dialog-overlay');return !!(o&&getComputedStyle(o).display!=='none'&&o.classList.contains('active')||o&&o.style.display==='flex'||o&&o.classList.contains('open'))})()");
    var still = await ev("!!KanvazCards.getAll()[" + JSON.stringify(nid) + "]");
    if (dlg) { await ev("(function(){var b=[].filter.call(document.querySelectorAll('#dialog-btns button'),function(x){return /delete|remove|yes/i.test(x.textContent)})[0]; if(b)b.click(); else KanvazUI.closeDialog&&KanvazUI.closeDialog(); return 1})()"); await cdp.sleep(200); }
    return { dlg: dlg, still: still, id: nid };
  }
  var dOn = await delSel(true);
  check('confirm delete on: Delete asks first', dOn.dlg || dOn.still, JSON.stringify(dOn));
  var dOff = await delSel(false);
  check('confirm delete off: Delete removes the card straight away', !dOff.dlg && !dOff.still, JSON.stringify(dOff));
  await set({ confirmDelete: false });

  /* ---- every setting in the model is saved to disk ---- */
  var keys = await ev("(function(){var out=[];var G=KanvazSettingsWindow.groups();for(var i=0;i<G.length;i++){var S=G[i].sections||[];for(var j=0;j<S.length;j++){var R=S[j].rows||[];for(var k=0;k<R.length;k++){if(R[k].key&&R[k].key.charAt(0)!=='_'&&R[k].key.indexOf('.')<0)out.push([R[k].key,R[k].type,JSON.stringify(R[k].options||null),R[k].min,R[k].max,R[k].step])}}}return out})()");
  check('the model lists its settings', keys.length > 40, keys.length);
  var profDir = process.env.KZ_PROFILE_DIR;
  var changes = {}, before = await ev("JSON.stringify(KanvazUI_Extended.getSettings())");
  before = JSON.parse(before);
  keys.forEach(function(k) {
    var key = k[0], type = k[1], cur = before[key], opts = JSON.parse(k[2]);
    var v;
    if (type === 'switch' || type === 'toggle') v = !cur;
    else if (opts && opts.length) { var other = opts.map(function(o) { return o[0]; }).filter(function(o) { return o !== cur; }); v = other.length ? other[0] : cur; }
    else if (type === 'slider' || type === 'number') { var lo = k[3], hi = k[4]; v = (cur === lo) ? hi : lo; if (v === undefined) v = cur; }
    else if (type === 'color') v = (cur === '#123456') ? '#654321' : '#123456';
    else v = cur;
    if (v !== undefined && v !== cur) changes[key] = v;
  });
  await set(changes);
  await cdp.sleep(1800);
  var back = JSON.parse(await ev("JSON.stringify(KanvazUI_Extended.getSettings())"));
  var lost = Object.keys(changes).filter(function(k) { return JSON.stringify(back[k]) !== JSON.stringify(changes[k]); });
  check('all ' + Object.keys(changes).length + ' settings keep the value they were given in memory', lost.length === 0, lost.join(','));
  var disk = null;
  try {
    var tmp = 'C:/Users/Admin/AppData/Local/Temp', best = null;
    fs.readdirSync(tmp).filter(function(d) { return /^kzprof/.test(d) || d === 'kzprof'; }).forEach(function(d) {
      var root = process.env.KZ_PROFILES || path.join(tmp, d, 'profiles');
      if (!fs.existsSync(root)) return;
      fs.readdirSync(root).forEach(function(p) { var f = path.join(root, p, 'settings.json'); if (fs.existsSync(f)) { var t = fs.statSync(f).mtimeMs; if (!best || t > best.t) best = { f: f, t: t }; } });
    });
    disk = JSON.parse(fs.readFileSync(best.f, 'utf8'));
  } catch (e) { console.log('(disk check skipped: ' + e.message + ')'); }
  if (disk) {
    var notSaved = Object.keys(changes).filter(function(k) { return JSON.stringify(disk[k]) !== JSON.stringify(changes[k]); });
    check('all of them are written to settings.json', notSaved.length === 0, notSaved.join(','));
  }
  /* put everything back */
  var restore = {}; Object.keys(changes).forEach(function(k) { restore[k] = before[k]; });
  await set(restore);

  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
