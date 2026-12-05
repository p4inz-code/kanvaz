/* update-format.js — the words and numbers on the update card. Pure, so test/update-format-test.js
   loads it directly. Dual export at the bottom. */

var KanvazUpdateFormat = (function() {

  function bytes(n) {
    n = Number(n);
    if (!isFinite(n) || n < 0) return '0 KB';
    if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
    var mb = n / (1024 * 1024);
    return (mb < 10 ? mb.toFixed(1) : String(Math.round(mb))) + ' MB';
  }

  function speed(bps) {
    bps = Number(bps);
    if (!isFinite(bps) || bps <= 0) return '';
    var mb = bps / (1024 * 1024);
    return (mb < 10 ? mb.toFixed(1) : String(Math.round(mb))) + ' MB/s';
  }

  /* "about 14 seconds left", "about 2 minutes left", or "" when it cannot be said yet. */
  function eta(remaining, bps) {
    remaining = Number(remaining); bps = Number(bps);
    if (!isFinite(remaining) || !isFinite(bps) || bps <= 0 || remaining <= 0) return '';
    var s = Math.ceil(remaining / bps);
    if (s < 5) return 'a few seconds left';
    if (s < 60) return 'about ' + s + ' seconds left';
    var m = Math.round(s / 60);
    return 'about ' + m + (m === 1 ? ' minute' : ' minutes') + ' left';
  }

  /* One line under the bar: "42 MB of 130 MB, 6.1 MB/s, about 14 seconds left". */
  function line(p) {
    p = p || {};
    var parts = [];
    if (p.total > 0) parts.push(bytes(p.transferred || 0) + ' of ' + bytes(p.total));
    var sp = speed(p.bytesPerSecond);
    if (sp) parts.push(sp);
    var e = eta((p.total || 0) - (p.transferred || 0), p.bytesPerSecond);
    if (e) parts.push(e);
    return parts.join(', ');
  }

  function percent(p) {
    p = p || {};
    var v = typeof p.percent === 'number' ? p.percent : (p.total > 0 ? (p.transferred / p.total) * 100 : 0);
    return Math.max(0, Math.min(100, Math.round(v)));
  }

  return { bytes: bytes, speed: speed, eta: eta, line: line, percent: percent };

})();

if (typeof module !== 'undefined' && module.exports) module.exports = KanvazUpdateFormat;
