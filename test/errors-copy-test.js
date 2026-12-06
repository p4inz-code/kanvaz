/* The error messages are plain, calm and complete. Run by npm run validate. */
var assert = require('assert');
var src = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'errors.js'), 'utf8');
var KanvazErrors = (function() { var window = {}; return eval(src + '; KanvazErrors'); })();
var info = KanvazErrors.info, codes = KanvazErrors.codes, keys = Object.keys(codes);
assert.strictEqual(Object.keys(info).length, keys.length, 'every code has a message');
keys.forEach(function(k) {
  var e = info[codes[k]];
  assert.ok(e, k + ' has copy');
  [e.msg, e.action].forEach(function(s) {
    assert.ok(s && s.length > 8, k + ' has text');
    assert.ok(!/[—–→←]/.test(s), k + ' has no dash or arrow: ' + s);
    assert.ok(!/Settings\s*(,|->)\s*(Developer|Reset)/i.test(s), k + ' names no menu that does not exist: ' + s);
    assert.ok(!/(oops|whoops|fatal|failed|invalid|illegal)/i.test(s), k + ' is not alarming: ' + s);
    assert.ok(s === s.replace(/!/g, ''), k + ' has no exclamation mark');
  });
  assert.ok(/[.]$/.test(e.msg) && /[.]$/.test(e.action), k + ' ends with a full stop');
  assert.ok(!/E\d{3}/.test(e.msg), k + ' has no code in the title');
});
console.log('errors-copy-test: all passed');
