/* The Settings window's data and search, checked without a screen. Run by npm run validate.
   Checks: every setting the window shows exists in the real defaults, every control type is one the window can
   draw, the hierarchy is complete, labels are unique, sliders and options are consistent with their defaults, and
   the search finds every row by its own name, by a synonym, by group and section names, and with words in any order. */
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var M = require('../src/settings-model.js');

/* The real defaults: lifted out of ui.js so a renamed or removed setting makes this test fail. */
var ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
var start = ui.indexOf('var SETTINGS_DEFAULTS = {');
assert.ok(start > -1, 'SETTINGS_DEFAULTS found in ui.js');
var depth = 0, end = start + 'var SETTINGS_DEFAULTS = '.length, i;
for (i = end; i < ui.length; i++) { if (ui[i] === '{') depth++; if (ui[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } } }
var SETTINGS_VERSION = 5;
var DEFAULTS = (new Function('SETTINGS_VERSION', 'return ' + ui.slice(start + 'var SETTINGS_DEFAULTS = '.length, end)))(SETTINGS_VERSION);

var G = M.build({ mac: false, themes: [['dark', 'Dark'], ['light', 'Light']] });
var DRAWN = ['switch', 'seg', 'select', 'slider', 'number', 'color', 'accent', 'font', 'fonts', 'bgfile', 'button', 'readability', 'preview', 'taskpreview', 'installinfo', 'wheeleditor', 'binding'];
var VIRTUAL = ['_titleBar'];   /* a key the window turns into two real settings */

function testHierarchy() {
  var ids = {};
  G.forEach(function(g) {
    assert.ok(g.id && g.name, 'group has id and name');
    assert.ok(!ids[g.id], 'group id is unique: ' + g.id); ids[g.id] = 1;
    if (g.legacy) { assert.strictEqual(g.sections.length, 0, g.id + ' shows an old block'); return; }
    assert.ok(g.sections.length >= 1, g.id + ' has sections');
    g.sections.forEach(function(s) { assert.ok(s.name && s.rows.length >= 1, g.id + ' / ' + s.name + ' has rows'); });
  });
  ['appearance', 'canvas', 'pen', 'menu', 'cards', 'window', 'files', 'keys', 'plugins', 'advanced'].forEach(function(id) { assert.ok(ids[id], 'group ' + id + ' exists'); });
  var ap = G.filter(function(g) { return g.id === 'appearance'; })[0];
  var names = ap.sections.map(function(s) { return s.name; });
  ['Preview', 'Theme and colour', 'Size and density', 'Fonts', 'Panel background', 'Cards', 'Motion and detail'].forEach(function(n) { assert.ok(names.indexOf(n) !== -1, 'Appearance has the section ' + n); });
}

function testRows() {
  var labels = {};
  M.flat(G).forEach(function(it) {
    var r = it.row, where = it.group.id + ' / ' + it.section.name + ' / ' + r.label;
    assert.ok(DRAWN.indexOf(r.type) !== -1, 'a control type the window can draw: ' + r.type + ' in ' + where);
    assert.ok(r.label && r.label.length > 1, 'row has a label: ' + where);
    if (r.type !== 'preview' && r.type !== 'taskpreview') { assert.ok(!labels[r.label], 'label is unique: ' + r.label); labels[r.label] = 1; }
    assert.ok(!/[—–→]/.test(r.label + (r.help || '')), 'no dash or arrow in: ' + where);
    if (r.key) {
      if (VIRTUAL.indexOf(r.key) === -1) {
        var top = r.key.split('.')[0];
        assert.ok(Object.prototype.hasOwnProperty.call(DEFAULTS, top), 'setting exists in the defaults: ' + r.key);
        var dv = M.getPath(DEFAULTS, r.key);
        assert.ok(dv !== undefined, 'nested default exists: ' + r.key);
        if (r.type === 'slider') {
          assert.ok(r.min < r.max && r.step > 0, 'slider range is sane: ' + r.key);
          assert.ok(dv >= r.min && dv <= r.max, 'slider default is inside its range: ' + r.key + ' = ' + dv);
          assert.ok(Math.abs((dv - r.min) / r.step - Math.round((dv - r.min) / r.step)) < 1e-9, 'slider default sits on a step: ' + r.key);
          (r.marks || []).forEach(function(m) { assert.ok(m >= r.min && m <= r.max, 'slider mark inside range: ' + r.key + ' ' + m); });
        }
        if (r.type === 'seg' || r.type === 'select') {
          var vals = r.options.map(function(o) { return o[0]; });
          assert.ok(vals.indexOf(dv) !== -1, 'the default is one of the options: ' + r.key + ' = ' + dv + ' of ' + vals.join(','));
          assert.strictEqual(vals.length, new Set(vals).size, 'options are unique: ' + r.key);
        }
        if (r.type === 'number') assert.ok(dv >= r.min && dv <= r.max, 'number default inside range: ' + r.key);
        if (r.type === 'switch') assert.strictEqual(typeof dv, 'boolean', 'switch is a boolean: ' + r.key);
      }
    }
    if (r.showIf) assert.ok(M.getPath(DEFAULTS, r.showIf) !== undefined, 'showIf points at a real setting: ' + r.showIf);
  });
}

function testRequiredSettings() {
  /* Everything promised for 9.9.2 has a home. */
  var keys = M.flat(G).map(function(it) { return it.row.key; }).filter(Boolean);
  ['theme', 'accentColor', 'density', 'textSize', 'uiFont', 'cardFont', 'monoFont', 'customFonts', 'panelBg.mode', 'panelBg.file', 'panelBg.fit', 'panelBg.dim', 'panelBg.blur', 'panelBg.tint', 'panelBg.still',
   'cardCorners', 'cardShadows', 'imageBorder', 'hideImageChrome', 'animationsOn', 'showMinimap', 'previewQuality', 'dotGridVisible', 'gridStyle', 'gridColor', 'canvasBgColor', 'leftDragPan',
   'scrollGesture', 'ctrlDragZoom', 'dragZoomSpeed', 'wheelZoomSpeed', 'gridSnapEnabled', 'gridSnapIncrement', 'doubleClickCreatesNote', 'cropMode', '_titleBar', 'alwaysOnTop', 'openOnStartup',
   'autosaveInterval', 'confirmDelete', 'defaultCardW', 'smartSearchEnabled'].forEach(function(k) { assert.ok(keys.indexOf(k) !== -1, 'a row exists for ' + k); });
  var ts = M.flat(G).filter(function(it) { return it.row.key === 'textSize'; })[0].row;
  assert.strictEqual(ts.max, 200, 'text size goes up to 200 percent');
  assert.strictEqual(ts.min, 80, 'text size starts at 80 percent');
  var actions = M.flat(G).filter(function(it) { return it.row.type === 'button'; }).map(function(it) { return it.row.action; });
  ['repair', 'openInstall', 'openData', 'reinstall', 'uninstall', 'island'].forEach(function(a) { assert.ok(actions.indexOf(a) !== -1, 'a button for ' + a); });
}

function testSearch() {
  var all = M.flat(G);
  /* Every row is found by its own label, typed in lower case and in upper case. */
  all.forEach(function(it) {
    if (it.row.type === 'preview') return;
    var q = it.row.label;
    [q, q.toUpperCase(), q.toLowerCase()].forEach(function(variant) {
      var hits = M.search(G, variant).map(function(h) { return h.row.label; });
      assert.ok(hits.indexOf(it.row.label) !== -1, 'search "' + variant + '" finds ' + it.row.label);
    });
    /* And by any single word of the label that is at least four letters long. */
    M.tokens(q).filter(function(w) { return w.length >= 4; }).forEach(function(w) {
      var hits = M.search(G, w).map(function(h) { return h.row.label; });
      assert.ok(hits.indexOf(it.row.label) !== -1, 'search "' + w + '" finds ' + it.row.label);
    });
  });
  function find(q, label) { var hits = M.search(G, q).map(function(h) { return h.row.label; }); assert.ok(hits.indexOf(label) !== -1, '"' + q + '" should find ' + label + ' (got ' + hits.slice(0, 6).join(', ') + ')'); }
  find('font', 'Interface font'); find('font', 'Card text font'); find('font', 'Your fonts'); find('font', 'Text size');
  find('typeface', 'Interface font'); find('import', 'Your fonts');
  find('size text', 'Text size'); find('text size', 'Text size'); find('zoom', 'Text size'); find('bigger', 'Text size'); find('200', 'Text size') ;
  find('wallpaper', 'Background'); find('gif', 'Background'); find('video', 'Background'); find('blur', 'Blur'); find('contrast', 'Panel tint');
  find('accent', 'Accent colour'); find('purple', 'Accent colour'); find('colour', 'Accent colour'); find('color', 'Accent colour');
  find('dark', 'Theme'); find('light', 'Theme');
  find('uninstall', 'Uninstall Kanvaz'); find('repair', 'Repair'); find('logs', 'Open settings and logs'); find('install', 'Open the install folder'); find('portable', 'This install');
  find('titlebar', 'Title bar'); find('autosave', 'Autosave every'); find('grid', 'Grid lines'); find('snap', 'Snap to the grid'); find('crop', 'When you crop a picture');
  find('appearance fonts', 'Interface font'); find('panel background blur', 'Blur'); find('window install', 'Uninstall Kanvaz');
  /* Words must all match, and nonsense finds nothing. */
  assert.strictEqual(M.search(G, 'zzzqqq').length, 0, 'nonsense finds nothing');
  assert.strictEqual(M.search(G, 'font zzzqqq').length, 0, 'every word has to match');
  assert.strictEqual(M.search(G, '').length, 0, 'an empty search finds nothing');
  assert.strictEqual(M.search(G, '   ').length, 0, 'a blank search finds nothing');
  /* A label match ranks above a help match: "font" puts a Font row before the Text size row. */
  var order = M.search(G, 'font').map(function(h) { return h.row.label; });
  assert.ok(order.indexOf('Interface font') < order.indexOf('Text size'), 'a name match ranks first');
  /* Symbols are harmless. */
  assert.doesNotThrow(function() { M.search(G, '(*[+?\\'); });
  assert.doesNotThrow(function() { M.search(G, '<script>alert(1)</script>'); });
}

function testMac() {
  var Gm = M.build({ mac: true, themes: [['dark', 'Dark'], ['light', 'Light']] });
  var tb = M.flat(Gm).filter(function(it) { return it.row.key === '_titleBar'; })[0].row;
  assert.ok(tb.options.every(function(o) { return o[0] !== 'remove'; }), 'Remove title bar is not offered on macOS');
}

function testThemes() {
  var Gt = M.build({ themes: [['dark', 'Dark'], ['light', 'Light'], ['a', 'A'], ['b', 'B']] });
  var th = M.flat(Gt).filter(function(it) { return it.row.key === 'theme'; })[0].row;
  assert.strictEqual(th.type, 'select', 'many themes use a drop-down');
  assert.strictEqual(th.options.length, 4);
}

testHierarchy(); testRows(); testRequiredSettings(); testSearch(); testMac(); testThemes();
console.log('settings-model-test: all passed');
