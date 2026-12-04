#!/usr/bin/env node
/* rewrite-latest.js: points latest.yml at a replaced setup file.
   Usage: node tools/rewrite-latest.js <latest.yml> <asset-name> <file>
   Rewrites sha512 (base64) and size for the entry whose url is <asset-name>, and the top-level
   sha512, so the updater's check passes for the file that is really published. */
var fs = require('fs');
var crypto = require('crypto');

function rewrite(text, assetName, buf) {
  var sha = crypto.createHash('sha512').update(buf).digest('base64');
  var size = buf.length;
  var lines = text.split(/\r?\n/);
  var inEntry = false, touched = 0;
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i];
    var url = /^\s*-\s*url:\s*(.+?)\s*$/.exec(l);
    if (url) { inEntry = url[1] === assetName; continue; }
    if (inEntry && /^\s+sha512:/.test(l)) { lines[i] = l.replace(/sha512:.*/, 'sha512: ' + sha); touched++; continue; }
    if (inEntry && /^\s+size:/.test(l)) { lines[i] = l.replace(/size:.*/, 'size: ' + size); touched++; continue; }
    if (/^\S/.test(l)) inEntry = false;
    if (/^sha512:/.test(l)) { lines[i] = 'sha512: ' + sha; touched++; }
  }
  if (touched < 3) throw new Error('latest.yml does not list ' + assetName + ' (changed ' + touched + ' fields, expected 3)');
  return { text: lines.join('\n'), sha512: sha, size: size };
}

if (require.main === module) {
  var a = process.argv.slice(2);
  if (a.length !== 3) { console.error('usage: rewrite-latest.js <latest.yml> <asset-name> <file>'); process.exit(2); }
  try {
    var r = rewrite(fs.readFileSync(a[0], 'utf8'), a[1], fs.readFileSync(a[2]));
    fs.writeFileSync(a[0], r.text);
    console.log('latest.yml now lists ' + a[1] + ' (' + r.size + ' bytes)');
  } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { rewrite: rewrite };
