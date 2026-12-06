/* Last settings probes: high contrast, island position, grid colour, density, text size, theme safety. */
module.exports = async function(cdp) {
  var pass = 0, fail = 0;
  function check(n, ok, x) { if (ok) pass++; else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' :: ' + x : '')); } }
  async function ev(c) { return cdp.eval(c); }
  async function set(o) { await ev("KanvazUI_Extended.updateSettings(" + JSON.stringify(o) + ")"); await cdp.sleep(250); }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Page.reload', { ignoreCache: true }); await cdp.sleep(4500);
  await ev("(function(){var f=document.getElementById('first-run');if(f)f.remove();var s=document.getElementById('startup-screen');if(s)s.remove();var b=[].filter.call(document.querySelectorAll('button'),function(x){return x.textContent.trim()==='Discard'})[0];if(b)b.click();return 1})()");
  await ev("KanvazSettingsWindow.close()");
  var rgb = function(v) { return ev("getComputedStyle(document.documentElement).getPropertyValue('" + v + "').trim().toLowerCase()"); };
  var lum = function(hex) { var n = parseInt(hex.replace('#', ''), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255; function f(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); } return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  var ratio = function(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  for (var theme of ['dark', 'light']) {
    await set({ theme: theme, highContrast: false });
    var t0 = await rgb('--color-text'), s0 = await rgb('--color-surface'), a0 = await rgb('--color-accent');
    var normal = ratio(t0, s0);
    await set({ theme: theme, highContrast: true });
    check(theme + ': high contrast sets data-contrast', (await ev("document.documentElement.getAttribute('data-contrast')")) === 'high');
    var t1 = await rgb('--color-text'), s1 = await rgb('--color-surface'), t3 = await rgb('--color-text-3'), b2 = await rgb('--color-border-2'), a1 = await rgb('--color-accent');
    check(theme + ': text on surface reaches AAA (7:1)', ratio(t1, s1) >= 7, ratio(t1, s1).toFixed(2));
    check(theme + ': the quietest text (text-3) still reaches 7:1', ratio(t3, s1) >= 7, ratio(t3, s1).toFixed(2));
    check(theme + ': borders reach 4.5:1 against the surface', ratio(b2, s1) >= 4.5, ratio(b2, s1).toFixed(2));
    check(theme + ': accent reaches 4.5:1 against the surface', ratio(a1, s1) >= 4.5, ratio(a1, s1).toFixed(2));
    check(theme + ': high contrast is stronger than normal', ratio(t1, s1) > normal, normal.toFixed(2) + ' -> ' + ratio(t1, s1).toFixed(2));
    var bw = await ev("getComputedStyle(document.getElementById('side-panel-rail')).borderTopWidth");
    check(theme + ': chrome gets a 2 px border', parseFloat(bw) >= 1.9, bw);
    await set({ highContrast: false });
    check(theme + ': turning it off removes the attribute', (await ev("document.documentElement.getAttribute('data-contrast')")) === null);
  }
  await set({ theme: 'dark' });

  /* island position */
  for (var p of ['bottom', 'left', 'right', 'top']) {
    await set({ islandPos: p });
    check('island position ' + p + ' sets the class', await ev("document.getElementById('island').classList.contains('island-pos-" + p + "')"));
  }
  /* grid colour */
  await set({ gridColor: '#ff0000' }); check('grid colour is stored and redraws (no error)', (await ev("KanvazUI_Extended.getSettings().gridColor")) === '#ff0000'); await set({ gridColor: '' });

  /* density and text size keep the rail and island in the window */
  for (var d of ['compact', 'comfortable', 'large']) {
    for (var ts of [100, 200]) {
      await set({ density: d, textSize: ts });
      var ok = await ev("(function(){var r=document.getElementById('side-panel-rail').getBoundingClientRect(),i=document.getElementById('island').getBoundingClientRect(),w=innerWidth,h=innerHeight;return r.right<=w&&r.bottom<=h+1&&i.left>=0&&i.right<=w+1})()");
      check('density ' + d + ', text ' + ts + '%: rail and island stay inside the window', ok);
      var over = await ev("document.documentElement.scrollWidth<=innerWidth+1&&document.body.scrollWidth<=innerWidth+1");
      check('density ' + d + ', text ' + ts + '%: the page does not scroll sideways', over);
    }
  }
  await set({ density: 'comfortable', textSize: 100 });

  /* theme safety: no component text falls under 4.5:1 in either theme on the main surfaces */
  for (var th of ['dark', 'light']) {
    await set({ theme: th });
    var s = await rgb('--color-surface'), s2 = await rgb('--color-surface-2'), c = await rgb('--color-canvas');
    var tx = await rgb('--color-text'), t2 = await rgb('--color-text-2'), t3x = await rgb('--color-text-3');
    check(th + ': text, text-2 and text-3 pass AA on surface, surface-2 and canvas', [tx, t2, t3x].every(function(t) { return [s, s2, c].every(function(b) { return ratio(t, b) >= 4.5; }); }), JSON.stringify([ratio(tx, s), ratio(t2, s2), ratio(t3x, c)]));
  }
  await set({ theme: 'dark' });
  console.log((fail ? 'FAIL: ' : 'PASS: ') + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail };
};
