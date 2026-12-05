#!/usr/bin/env node
/* contrast-test.js: text and its background must be easy to read in every built-in theme (WCAG AA), and
   state colours must differ in lightness, not only hue. Reads the tokens straight from src/main.css.
   Run: node test/contrast-test.js */
var fs = require('fs');
var path = require('path');
var css = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.css'), 'utf8');

function block(selector) {
  var i = css.indexOf(selector + ' {');
  if (i === -1) throw new Error('theme block not found: ' + selector);
  return css.slice(i, css.indexOf('\n}', i));
}
function tokens(text) {
  var out = {}, re = /--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g, m;
  while ((m = re.exec(text)) !== null) out[m[1]] = m[2];
  return out;
}
function lum(hex) {
  var n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function(v) {
    v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  var x = lum(a), y = lum(b), hi = Math.max(x, y), lo = Math.min(x, y);
  return (hi + 0.05) / (lo + 0.05);
}

var themes = {
  dark: Object.assign({}, tokens(block(':root'))),
  light: null
};
themes.light = Object.assign({}, themes.dark, tokens(block(':root[data-theme="light"]')));

var failures = [];
var checks = [
  ['text', 'color-bg', 4.5], ['text', 'color-surface', 4.5], ['text', 'color-surface-2', 4.5],
  ['text-2', 'color-bg', 4.5], ['text-2', 'color-surface', 4.5], ['text-2', 'color-surface-2', 4.5],
  ['text-3', 'color-bg', 4.5], ['text-3', 'color-surface', 4.5], ['text-3', 'color-surface-2', 4.5],
  ['color-accent', 'color-bg', 3], ['color-accent', 'color-surface', 3],
  ['color-red', 'color-surface', 3], ['color-green', 'color-surface', 3], ['color-amber', 'color-surface', 3]
];
Object.keys(themes).forEach(function(name) {
  var t = themes[name];
  checks.forEach(function(c) {
    var a = t[c[0]] || t['color-' + c[0]], b = t[c[1]];
    if (!a || !b) return;
    var r = ratio(a, b);
    if (r < c[2]) failures.push(name + ': ' + c[0] + ' on ' + c[1] + ' is ' + r.toFixed(2) + ' to 1, needs ' + c[2]);
  });
  /* ok and problem must differ in lightness so they stay apart for red-green colour blindness */
  if (t['color-red'] && t['color-green']) {
    var d = Math.abs(lum(t['color-red']) - lum(t['color-green']));
    if (d < 0.08) failures.push(name + ': red and green have almost the same lightness (' + d.toFixed(3) + '), so they merge for red-green colour blindness');
  }
});
if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
console.log('contrast-test: all passed');
